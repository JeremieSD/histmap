// Writes real archives with writePmtiles and reads them with the real pmtiles library, on the edge cases of
// proofs/Histmap/Archive.lean. The proof is about a model; this test ties the model to this code.
import { gunzipSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { findTile, PMTiles, readVarint, SharedPromiseCache, tileIdToZxy, zxyToTileId } from 'pmtiles';
import { writePmtiles } from '../../scripts/borders/pmtiles-writer.mjs';

const HEADER_BYTES = 127;
const INITIAL_READ = 16384;

function memorySource(bytes, calls = []) {
  return {
    getKey: () => 'mem',
    getBytes: async (offset, length) => {
      calls.push([offset, length]);
      return { data: bytes.buffer.slice(bytes.byteOffset + offset, bytes.byteOffset + offset + length) };
    },
  };
}

// why: the default decompression uses streams; thousands of reads with gunzipSync take less time
const fastDecompress = async (buf, compression) => (compression === 2 ? new Uint8Array(gunzipSync(new Uint8Array(buf))).buffer : buf);

function readerOf(bytes, calls) {
  return new PMTiles(memorySource(bytes, calls), new SharedPromiseCache(1000, true, fastDecompress), fastDecompress);
}

// why: tile lengths with no pattern keep the directory from compressing into the small root budget
const dataOf = (i) => {
  let seed = i + 1;
  let text = `tile ${i} `;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed;
  };
  for (let n = next() % 200; n > 0; n--) text += next().toString(36)[1] ?? '0';
  return gzipSync(Buffer.from(text));
};
const tileOfId = (id, data) => {
  const [z, x, y] = tileIdToZxy(id);
  return { z, x, y, data };
};
const META = { minZoom: 0, maxZoom: 26, bounds: [-180, -85, 180, 85], metadata: { name: 'test' } };

// Random text that gzip cannot make small, so the budget of the root is small and few tiles need leaves.
function bigMetadata() {
  let seed = 12345;
  let text = '';
  while (text.length < 24000) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    text += seed.toString(36);
  }
  return { ...META, metadata: { name: 'test', text } };
}

async function readId(reader, id) {
  const [z, x, y] = tileIdToZxy(id);
  const got = await reader.getZxy(z, x, y);
  return got === undefined ? undefined : Buffer.from(got.data).toString();
}

// Each id in `query`: the reader gives the tile of `byId`, or undefined if `byId` has no tile.
async function expectIds(bytes, byId, query) {
  const reader = readerOf(bytes);
  for (const id of query) {
    const want = byId.get(id);
    const got = await readId(reader, id);
    if (got !== (want === undefined ? undefined : gunzipSync(want).toString())) {
      expect.fail(`id ${id}: got ${got}, want ${want === undefined ? 'no tile' : gunzipSync(want).toString()}`);
    }
  }
}

async function directories(bytes) {
  const source = memorySource(bytes);
  const cache = new SharedPromiseCache(1000, true, fastDecompress);
  const header = await cache.getHeader(source);
  const root = await cache.getDirectory(source, header.rootDirectoryOffset, header.rootDirectoryLength, header);
  const leaf = (pointer) => cache.getDirectory(source, header.leafDirectoryOffset + pointer.offset, pointer.length, header);
  return { header, root, leaf };
}

const FIRST_Z8 = zxyToTileId(8, 0, 0);

describe('Lean Archive model: findTile (the theorem findTile_spec)', () => {
  // The rule of the proof: the last entry with id <= q, then its run test; runLength 0 always passes.
  function spec(entries, q) {
    const below = entries.filter((e) => e.tileId <= q);
    const e = below[below.length - 1];
    if (!e) return null;
    return e.runLength === 0 || q - e.tileId < e.runLength ? e : null;
  }

  it('the real findTile equals the rule on 3000 random sorted directories', () => {
    let seed = 7;
    const next = (n) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let round = 0; round < 3000; round++) {
      const entries = [];
      let id = next(4);
      for (let n = next(12); n > 0; n--) {
        entries.push({ tileId: id, offset: next(100), length: next(10), runLength: next(4) });
        id += 1 + next(5);
      }
      for (let q = 0; q <= id + 2; q++) expect(findTile(entries, q)).toBe(spec(entries, q));
    }
  });

  it('with two entries of one id, the real findTile is not the rule (the theorem duplicate_id_loses_tile)', () => {
    const entries = [{ tileId: 5, offset: 0, length: 1, runLength: 1 }, { tileId: 5, offset: 1, length: 1, runLength: 1 }];
    expect(findTile(entries, 5)).toBe(entries[0]);
    expect(spec(entries, 5)).toBe(entries[1]);
  });
});

describe('Lean Archive model: readVarint (the theorem readVarint_encode)', () => {
  function varint(value) {
    const out = [];
    let v = value;
    while (v >= 128n) {
      out.push(Number(v % 128n) + 128);
      v /= 128n;
    }
    out.push(Number(v));
    return Uint8Array.from(out);
  }

  it('reads each value below 2^53 and leaves the next byte', () => {
    for (let bits = 0; bits < 53; bits++) {
      for (const delta of [-1n, 0n, 1n]) {
        const value = (1n << BigInt(bits)) + delta;
        if (value < 0n || value >= 1n << 53n) continue;
        const bytes = varint(value);
        const p = { buf: Uint8Array.from([...bytes, 42]), pos: 0 };
        expect(readVarint(p)).toBe(Number(value));
        expect(p.pos).toBe(bytes.length);
      }
    }
  });

  it('above 2^53 a JS number rounds: 2^53 + 1 reads as 2^53', () => {
    expect(readVarint({ buf: varint((1n << 53n) + 1n), pos: 0 })).toBe(2 ** 53);
  });

  // why: documents a limit of the library (the theorem varint_over_2_64). The body fails on the real code, so `fails` is green.
  it.fails('2^64 reads back as 2^64 (false: the reader gives 0, with no error)', () => {
    expect(readVarint({ buf: varint(1n << 64n), pos: 0 })).toBe(2 ** 64);
  });

  it('11 bytes throw', () => {
    expect(() => readVarint({ buf: varint(1n << 70n), pos: 0 })).toThrow('10 bytes');
  });
});

describe('Lean Archive model: the ids of zxyToTileId (what the writer assumes)', () => {
  it('is injective and increases with the zoom on zooms 0 to 7, and tileIdToZxy undoes it', () => {
    const seen = new Set();
    let expected = 0;
    for (let z = 0; z <= 7; z++) {
      for (let x = 0; x < 2 ** z; x++) {
        for (let y = 0; y < 2 ** z; y++) {
          const id = zxyToTileId(z, x, y);
          expect(seen.has(id)).toBe(false);
          seen.add(id);
          expect(tileIdToZxy(id)).toEqual([z, x, y]);
        }
      }
      expected += 4 ** z;
      // why: all ids of zooms up to z are below the first id of the next zoom, so `low` comes first
      expect(zxyToTileId(z + 1, 0, 0)).toBe(expected);
    }
    expect(seen.size).toBe(expected);
  });

  it('the largest id of zoom 26 is safe (the theorem tile_ids_safe)', () => {
    const last = (4 ** 27 - 1) / 3 - 1;
    expect(Number.isSafeInteger(last)).toBe(true);
    expect(zxyToTileId(26, 2 ** 26 - 1, 0)).toBe(last);
    expect(() => zxyToTileId(27, 0, 0)).toThrow();
  });
});

describe('Lean Archive model: real archive, one directory', () => {
  it('an archive with no tiles gives undefined and does not throw', async () => {
    const bytes = writePmtiles([], { ...META, maxZoom: 0 });
    expect(await new PMTiles(memorySource(bytes)).getZxy(0, 0, 0)).toBeUndefined();
  });

  it('runs, gaps, dedupe, unsorted input: each id in the range, with the default decompression too', async () => {
    const a = dataOf(1);
    const b = dataOf(2);
    const ids = [0, 1, 2, 3, 7, 8, 9, 20, 21, 22, 40];
    const datas = [a, a, a, b, a, a, b, b, b, a, a];
    const byId = new Map(ids.map((id, i) => [id, datas[i]]));
    const tiles = ids.map((id, i) => tileOfId(id, datas[i])).reverse();
    const bytes = writePmtiles(tiles, META);
    const { root, header } = await directories(bytes);
    expect(root.every((e) => e.runLength > 0)).toBe(true);
    expect(header.numTileEntries).toBe(root.length);
    expect(root.length).toBeLessThan(ids.length); // the runs merged
    await expectIds(bytes, byId, Array.from({ length: 50 }, (_, id) => id));
    const reader = new PMTiles(memorySource(bytes));
    const got = await reader.getZxy(...tileIdToZxy(21));
    expect(Buffer.from(got.data)).toEqual(gunzipSync(b));
  });

  it('ids over 2^32 and near the limit of zoom 26: deltas, runs and offsets read back', async () => {
    const edge = 2 ** 32;
    const last = (4 ** 27 - 1) / 3 - 1;
    const ids = [3, edge - 1, edge, edge + 1, edge + 5, last - 1, last];
    const shared = dataOf(9);
    const datas = [dataOf(1), shared, shared, shared, dataOf(5), dataOf(6), dataOf(7)];
    const byId = new Map(ids.map((id, i) => [id, datas[i]]));
    const bytes = writePmtiles(ids.map((id, i) => tileOfId(id, datas[i])), META);
    await expectIds(bytes, byId, [2, 3, 4, edge - 2, edge - 1, edge, edge + 1, edge + 2, edge + 4, edge + 5, edge + 6, last - 2, last - 1, last]);
  });

  // why: documents the hypothesis of injective ids (the theorem duplicate_id_loses_tile). `tileCollection` gives one tile per
  // coordinate, so production does not reach this. The body fails on the real code, so `fails` is green.
  it.fails('two tiles with one z/x/y: writePmtiles throws (false: it writes them, and one is lost)', () => {
    const tiles = [{ z: 1, x: 0, y: 0, data: dataOf(1) }, { z: 1, x: 0, y: 0, data: dataOf(2) }];
    expect(() => writePmtiles(tiles, META)).toThrow();
  });

  // why: documents the limit that is in the model notes. `tileCollection` gives gzip bytes, never an empty tile.
  it.fails('a tile with no bytes reads back with no bytes (false: gunzip of nothing fails)', async () => {
    const bytes = writePmtiles([{ z: 0, x: 0, y: 0, data: new Uint8Array(0) }], { ...META, maxZoom: 0 });
    const got = await new PMTiles(memorySource(bytes)).getZxy(0, 0, 0);
    expect(got.data.byteLength).toBe(0);
  });
});

describe('Lean Archive model: real archive, root and leaves (the theorem read_two_level)', () => {
  const COUNT = 9000;
  const highIds = Array.from({ length: COUNT }, (_, i) => FIRST_Z8 + 2 * i); // why: each odd id is a gap, also at a leaf boundary
  const highTiles = highIds.map((id, i) => tileOfId(id, dataOf(i)));

  it('no low entries, an id below the first pointer, gaps at leaf boundaries, ids above all', async () => {
    const byId = new Map(highTiles.map((t, i) => [highIds[i], t.data]));
    const bytes = writePmtiles(highTiles, bigMetadata());
    const { root, leaf, header } = await directories(bytes);
    expect(header.rootDirectoryOffset + header.rootDirectoryLength + header.jsonMetadataLength).toBeLessThanOrEqual(INITIAL_READ);
    expect(HEADER_BYTES).toBe(header.rootDirectoryOffset);
    expect(root.length).toBeGreaterThanOrEqual(3);
    expect(root.every((e) => e.runLength === 0)).toBe(true);
    const leaves = await Promise.all(root.map(leaf));
    expect(leaves.flat().map((e) => e.tileId)).toEqual(highIds); // the leaves hold all entries, in order
    const boundaries = root.slice(1).flatMap((p) => [p.tileId - 2, p.tileId - 1, p.tileId, p.tileId + 1]);
    const query = [0, 5, FIRST_Z8 - 1, ...boundaries, highIds[COUNT - 1], highIds[COUNT - 1] + 1, highIds[COUNT - 1] + 1000];
    await expectIds(bytes, byId, query);
    await expectIds(bytes, byId, highIds.filter((_, i) => i % 7 === 0));
    await expectIds(bytes, byId, highIds.filter((_, i) => i % 7 === 3).map((id) => id + 1));
  });

  it('low entries before the pointers: low ids need no leaf read, and the last low entry ends in a gap', async () => {
    const lowIds = [0, 2, 3, 20];
    const lowTiles = lowIds.map((id) => tileOfId(id, dataOf(5000 + id)));
    const tiles = [...highTiles, ...lowTiles];
    const byId = new Map(tiles.map((t) => [zxyToTileId(t.z, t.x, t.y), t.data]));
    const bytes = writePmtiles(tiles, bigMetadata(), { rootMaxZoom: 2 });
    const { root } = await directories(bytes);
    expect(root.slice(0, lowIds.length).map((e) => e.tileId)).toEqual(lowIds);
    expect(root[lowIds.length].runLength).toBe(0);
    const calls = [];
    const reader = readerOf(bytes, calls);
    await readId(reader, 3);
    const { rootDirectoryOffset: rootOff, tileDataOffset } = await reader.getHeader();
    expect(rootOff).toBe(HEADER_BYTES);
    expect(calls.slice(1).every(([offset]) => offset >= tileDataOffset)).toBe(true); // the first call read the header and root
    await expectIds(bytes, byId, [0, 1, 2, 3, 4, 19, 20, 21, 22, FIRST_Z8 - 1, FIRST_Z8, FIRST_Z8 + 1, FIRST_Z8 + 2]);
  });

  it('a merged run that starts below firstLeafId and crosses it stays in the root and reads with no leaf', async () => {
    const shared = dataOf(77777);
    const first = zxyToTileId(3, 0, 0); // rootMaxZoom 2
    const runIds = [first - 2, first - 1, first, first + 1];
    const tiles = [...highTiles, ...runIds.map((id) => tileOfId(id, shared))];
    const byId = new Map(tiles.map((t) => [zxyToTileId(t.z, t.x, t.y), t.data]));
    const bytes = writePmtiles(tiles, bigMetadata(), { rootMaxZoom: 2 });
    const { root } = await directories(bytes);
    expect(root[0]).toMatchObject({ tileId: first - 2, runLength: 4 });
    expect(root[0].tileId + root[0].runLength).toBeGreaterThan(first);
    expect(root[1].runLength).toBe(0);
    const calls = [];
    const reader = readerOf(bytes, calls);
    expect(await readId(reader, first + 1)).toBe(gunzipSync(shared).toString());
    const { tileDataOffset } = await reader.getHeader();
    expect(calls.slice(1).every(([offset]) => offset >= tileDataOffset)).toBe(true); // no leaf read
    await expectIds(bytes, byId, [first - 3, ...runIds, first + 2, first + 3, FIRST_Z8 - 1, FIRST_Z8]);
  });

  it('a leaf pointer whose offset equals the end of the tile entry before it reads back (the theorem pointer_zero_harmless)', async () => {
    // An empty tile at offset 0 ends at 0, and the first leaf has offset 0: the writer writes the code 0 for the pointer.
    const tiles = [{ z: 0, x: 0, y: 0, data: new Uint8Array(0) }, ...highTiles];
    const bytes = writePmtiles(tiles, bigMetadata(), { rootMaxZoom: 2 });
    const { root, leaf } = await directories(bytes);
    expect(root[0]).toMatchObject({ tileId: 0, offset: 0, length: 0, runLength: 1 });
    expect(root[1]).toMatchObject({ tileId: FIRST_Z8, offset: 0, runLength: 0 });
    expect((await leaf(root[1]))[0].tileId).toBe(FIRST_Z8);
    await expectIds(bytes, new Map(highTiles.map((t, i) => [highIds[i], t.data])), [FIRST_Z8, FIRST_Z8 + 1, highIds[COUNT - 1]]);
  });

  it('a tile entry with a real end, then pointers: the first pointer has code 1, and tile offsets stay correct', async () => {
    const low = tileOfId(0, dataOf(4000));
    const tiles = [low, ...highTiles];
    const bytes = writePmtiles(tiles, bigMetadata(), { rootMaxZoom: 2 });
    const { root } = await directories(bytes);
    expect(root[0].length).toBeGreaterThan(0);
    expect(root[1].offset).toBe(0);
    expect(root[2].offset).toBe(root[1].offset + root[1].length);
    await expectIds(bytes, new Map([[0, low.data]]), [0, 1]);
  });

  it('high empty and a root over the budget: the writer throws and writes nothing wrong', () => {
    expect(() => writePmtiles(highTiles, bigMetadata(), { rootMaxZoom: 8 })).toThrow('Root directory is');
  });
});
