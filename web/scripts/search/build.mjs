// Builds a compact global search index (<out>/search.json) from the low-zoom tiles of <out>/earth.pmtiles.
// Usage: node scripts/search/build.mjs --out public/data [--limit 25000] [--max-zoom 6]
import { VectorTile } from '@mapbox/vector-tile';
import { closeSync, existsSync, openSync, readSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { PbfReader } from 'pbf';
import { PMTiles } from 'pmtiles';

function fileSource(filePath) {
  const fd = openSync(filePath, 'r');
  const size = statSync(filePath).size;
  return {
    getKey: () => filePath,
    async getBytes(offset, length) {
      const len = Math.min(length, Math.max(0, size - offset));
      const buf = Buffer.alloc(len);
      readSync(fd, buf, 0, len, offset);
      return { data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
    },
    close: () => closeSync(fd),
  };
}

function decodeTile(data) {
  let bytes = new Uint8Array(data);
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    bytes = gunzipSync(bytes);
  }
  return new VectorTile(new PbfReader(bytes));
}

export async function buildSearchIndex(pmtilesPath, { limit = 25000, maxZoom = 6 } = {}) {
  const src = fileSource(pmtilesPath);
  const byQid = new Map();
  try {
    const archive = new PMTiles(src);
    const header = await archive.getHeader();
    const minZ = header.minZoom ?? 0;
    const maxZ = Math.min(header.maxZoom ?? maxZoom, maxZoom);
    for (let z = minZ; z <= maxZ; z++) {
      const dim = 1 << z;
      for (let x = 0; x < dim; x++) {
        for (let y = 0; y < dim; y++) {
          const tile = await archive.getZxy(z, x, y);
          if (!tile?.data) continue;
          const vt = decodeTile(tile.data);
          const layer = vt.layers.items;
          if (!layer) continue;
          for (let k = 0; k < layer.length; k++) {
            const f = layer.feature(k);
            const p = f.properties ?? {};
            const qid = p.qid;
            const name = p.label ?? p.title;
            if (qid === undefined || qid === null || !name) continue;
            const geo = f.toGeoJSON(x, y, z);
            const coords = geo.geometry?.type === 'Point' ? geo.geometry.coordinates : null;
            if (!coords || !Number.isFinite(coords[0]) || !Number.isFinite(coords[1])) continue;
            const imp = Number(p.i ?? 0);
            const prev = byQid.get(qid);
            // Keep highest-zoom coordinates (and highest importance if different).
            if (!prev || z > prev.z || imp > prev.i) {
              byQid.set(qid, {
                qid,
                name: String(name),
                title: p.title && p.title !== name ? String(p.title) : null,
                lat: Math.round(coords[1] * 10000) / 10000,
                lon: Math.round(coords[0] * 10000) / 10000,
                s: p.s !== undefined && p.s !== null ? Number(p.s) : null,
                e: p.e !== undefined && p.e !== null ? Number(p.e) : null,
                g: Number(p.g ?? 10),
                i: imp,
                z,
              });
            }
          }
        }
      }
    }
  } finally {
    src.close();
  }

  const rows = [...byQid.values()]
    .sort((a, b) => b.i - a.i || a.qid - b.qid)
    .slice(0, limit)
    .map((r) => [r.qid, r.name, r.title, r.lat, r.lon, r.s, r.e, r.g, r.i]);
  return rows;
}

async function main() {
  const args = { out: null, limit: 25000, maxZoom: 6 };
  for (let i = 2; i < process.argv.length; i += 2) {
    const flag = process.argv[i];
    const val = process.argv[i + 1];
    if (flag === '--out') args.out = val;
    else if (flag === '--limit') args.limit = Number(val);
    else if (flag === '--max-zoom') args.maxZoom = Number(val);
  }
  if (!args.out) {
    console.error('usage: node scripts/search/build.mjs --out <dir> [--limit 25000] [--max-zoom 6]');
    process.exit(1);
  }
  const srcPath = join(args.out, 'earth.pmtiles');
  if (!existsSync(srcPath)) {
    console.error(`${srcPath} not found`);
    process.exit(1);
  }
  const rows = await buildSearchIndex(srcPath, { limit: args.limit, maxZoom: args.maxZoom });
  const outPath = join(args.out, 'search.json');
  const tmpPath = `${outPath}.part`;
  writeFileSync(tmpPath, JSON.stringify(rows));
  renameSync(tmpPath, outPath);
  const mb = (statSync(outPath).size / (1024 * 1024)).toFixed(2);
  console.log(`Wrote ${rows.length} search items to ${outPath} (${mb} MB)`);
}

if (process.argv[1]?.endsWith('build.mjs')) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
