import { describe, expect, it } from 'vitest';
import { FAILURES_TO_STOP, RELIEF_TILES, RETRY_MS, createReliefProtocol, flatTile } from '../../src/relief.js';

const TILE = 'relief://s3.amazonaws.com/elevation-tiles-prod/terrarium/5/17/11.png';
const bytes = (n) => new Uint8Array([n, n, n]).buffer;
const ok = (n) => ({ ok: true, status: 200, arrayBuffer: async () => bytes(n) });
const first = (r) => new Uint8Array(r.data)[0];
/** A promise and its resolve function. */
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}

describe('relief protocol', () => {
  it('the tile URL template uses the relief protocol for the AWS Terrain Tiles', () => {
    expect(RELIEF_TILES).toBe('relief://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png');
  });

  it('the flat tile is a 256 px PNG, a new buffer each time', () => {
    const a = flatTile().data;
    const b = flatTile().data;
    expect(a).not.toBe(b);
    const v = new DataView(a);
    expect([...new Uint8Array(a, 1, 3)].map((c) => String.fromCharCode(c)).join('')).toBe('PNG');
    expect([v.getUint32(16), v.getUint32(20)]).toEqual([256, 256]); // IHDR width and height
  });

  it('fetches the tile over https', async () => {
    const urls = [];
    const load = createReliefProtocol(async (url) => { urls.push(url); return ok(7); });
    expect(first(await load({ url: TILE }, new AbortController()))).toBe(7);
    expect(urls).toEqual(['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/5/17/11.png']);
  });

  it('when the server cannot be reached: one request, flat tiles for all, a new test after RETRY_MS', async () => {
    let t = 0;
    let calls = 0;
    const gate = deferred();
    const load = createReliefProtocol(async () => {
      calls++;
      await gate.promise;
      throw new TypeError('Failed to fetch');
    }, () => t);
    const tiles = [1, 2, 3, 4].map(() => load({ url: TILE }, new AbortController()));
    gate.resolve();
    const got = await Promise.all(tiles);
    expect(calls).toBe(1); // the others waited for the first and got flat tiles
    for (const r of got) expect(new DataView(r.data).getUint32(16)).toBe(256);
    await load({ url: TILE }, new AbortController());
    expect(calls).toBe(1);
    t = RETRY_MS + 1;
    await load({ url: TILE }, new AbortController());
    expect(calls).toBe(2);
  });

  it('an HTTP error counts as a failure too', async () => {
    let calls = 0;
    const load = createReliefProtocol(async () => { calls++; return { ok: false, status: 403 }; }, () => 0);
    const r = await load({ url: TILE }, new AbortController());
    expect(new DataView(r.data).getUint32(16)).toBe(256);
    await load({ url: TILE }, new AbortController());
    expect(calls).toBe(1);
  });

  it('after a working request the tiles load in parallel', async () => {
    let open = 0;
    let most = 0;
    const load = createReliefProtocol(async () => {
      open++;
      most = Math.max(most, open);
      await new Promise((r) => setTimeout(r, 5));
      open--;
      return ok(1);
    });
    await load({ url: TILE }, new AbortController());
    await Promise.all([1, 2, 3].map(() => load({ url: TILE }, new AbortController())));
    expect(most).toBe(3);
  });

  it('a cancelled test request is no failure: the next request tests the server', async () => {
    const calls = [];
    const load = createReliefProtocol(async (url, { signal }) => {
      calls.push(url);
      if (calls.length === 1) {
        await new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))));
      }
      return ok(9);
    });
    const ac = new AbortController();
    const cancelled = load({ url: TILE }, ac);
    const waiting = load({ url: TILE }, new AbortController());
    ac.abort();
    await expect(cancelled).rejects.toThrow();
    expect(first(await waiting)).toBe(9);
    expect(calls.length).toBe(2);
  });

  it('after the server worked, one failed tile does not make the tiles flat; FAILURES_TO_STOP in a row do', async () => {
    expect(FAILURES_TO_STOP).toBe(3);
    const answers = [ok(1), null, ok(2), null, null, null, ok(3)]; // null: a network error
    let calls = 0;
    const load = createReliefProtocol(async () => {
      const a = answers[calls++];
      if (!a) throw new TypeError('Failed to fetch');
      return a;
    }, () => 0);
    const get = () => load({ url: TILE }, new AbortController());
    expect(first(await get())).toBe(1);
    await get(); // one failure: a flat tile
    expect(first(await get())).toBe(2); // still fetched; the success resets the count
    await get();
    await get();
    await get(); // the third failure in a row: the server counts as down
    expect(calls).toBe(6);
    await get();
    expect(calls).toBe(6); // flat, not fetched
  });

  it('a tile that waits for the test request stops at once when it is cancelled', async () => {
    const gate = deferred();
    const load = createReliefProtocol(async () => {
      await gate.promise;
      return ok(1);
    });
    load({ url: TILE }, new AbortController()); // the test request
    const ac = new AbortController();
    const waiting = load({ url: TILE }, ac);
    ac.abort();
    await expect(waiting).rejects.toThrow();
    gate.resolve();
  });
});
