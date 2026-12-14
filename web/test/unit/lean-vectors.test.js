// Runs the real range cache and view tiles on the inputs that the Lean models in proofs/ made, and compares the
// results. The proofs are about the models; these tests tie the models to this code.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createRangeCache } from '../../src/archive-cache.js';
import { viewTiles } from '../../src/border-prefetch.js';

const vectors = (name) => JSON.parse(readFileSync(new URL(`../../../proofs/vectors/${name}.json`, import.meta.url), 'utf8'));

describe('Lean model agreement', () => {
  it('createRangeCache gives the bytes, keys and fetches of the model', async () => {
    const cases = vectors('range-cache');
    expect(cases.length).toBe(40);
    for (const { maxBytes, sizes, steps } of cases) {
      const cache = createRangeCache(maxBytes);
      const getBytes = vi.fn(async (offset) => ({ data: new ArrayBuffer(sizes[offset]), etag: 'e' }));
      const source = cache.source('u', { getBytes });
      for (const [key, bytes, fetches, kept] of steps) {
        await source.getBytes(key, sizes[key]);
        // why: let the `finally` of the fetch end, so `has` shows only what the cache keeps
        await new Promise((resolve) => setImmediate(resolve));
        expect(cache.bytes).toBe(bytes);
        expect(getBytes.mock.calls.length).toBe(fetches);
        expect(sizes.map((size, k) => k).filter((k) => cache.has('u', k, sizes[k]))).toEqual(kept);
      }
    }
  });

  it('viewTiles gives the columns of the model, also across the antimeridian', () => {
    const cases = vectors('columns');
    expect(cases.length).toBeGreaterThan(1000);
    for (const [z, w, e, columns, around] of cases) {
      const n = 2 ** z;
      const centre = (x) => -180 + ((x + 0.5) * 360) / n;
      // why: `around` starts just east of the centre of a column and ends just west of it
      const step = around ? 36 / n : 0;
      const tiles = viewTiles([centre(w) + step, 0, centre(e) - step, 0], z);
      expect(tiles.map(([, x]) => x)).toEqual(columns);
    }
  });
});
