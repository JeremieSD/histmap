// Runs the real createBorderStore on traces that the Lean model in proofs/Histmap/BorderSwap.lean made, and compares
// the opens and the onEvict calls. The proof is about the model; this test ties its store to this code. The swap
// tasks are closures inside start() of main.js and need a map, so no test runs them on model traces. The last
// test only checks that main.js still has the shape that the model copies.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createBorderStore } from '../../src/borders.js';

const tick = () => new Promise((r) => setImmediate(r));
const urlOf = (u) => `borders/tiles/${u}.lines.pmtiles`;

describe('Lean model of the border swap', () => {
  it('createBorderStore gives the opens and the evictions of the model', async () => {
    const cases = JSON.parse(readFileSync(new URL('../../../proofs/vectors/border-store.json', import.meta.url), 'utf8'));
    expect(cases.length).toBe(40);
    let evictions = 0;
    for (const { cap, steps } of cases) {
      const index = Array.from({ length: 8 }, (_, i) => ({ year: i, linesTiles: `tiles/${i}.lines.pmtiles` }));
      const ends = [];
      const evicted = [];
      let use = 0;
      const store = createBorderStore(async () => index, '', (url) => new Promise((resolve, reject) => {
        ends.push({ resolve, reject });
      }), cap, {
        onEvict: (url) => evicted.push(url),
        inUse: (url) => (use >>> Number(url.match(/(\d+)\.lines/)[1])) % 2 === 1,
      });
      for (const [op, arg, opens, gone] of steps) {
        if (op === 0) store.archive(arg, 'lines').catch(() => {});
        else if (op === 1) ends[arg].resolve();
        else if (op === 2) ends[arg].reject(new Error('fails'));
        else use = arg;
        await tick();
        expect(ends.length).toBe(opens);
        expect(evicted).toEqual(gone.map(urlOf));
      }
      evictions += evicted.length;
    }
    expect(evictions).toBeGreaterThan(20); // the traces reach the eviction
  }, 60000);

  it('main.js still has the checks that the model copies', () => {
    const main = readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8');
    for (const text of [
      'if (my !== settleGeneration || globeLoading || state.globe !== globe.slug) return;',
      'if (my !== generation) return; // a newer globe change started',
      'bordersGeneration++; // drop border loads for the old style',
      'if (key === bordersFailed) return;',
      'if (!(await bordersReady(my))) return;',
      "if (urls[i] && bordersShown[role] !== null && !slots[role].parked) stageBorderTiles(role, urls[i]);",
      'if (!(await bordersSwapped(my))) return;',
      'if (my !== bordersGeneration) return false;',
      'inUse: (url) => borderArchivesOnMap().has(url),',
    ]) expect(main).toContain(text);
  });
});
