// Neighbour repair of the computed identity colours (Plan I, task 3): write src/era-styles/colour-repairs.json
// (computed key -> COMPUTED palette index) so that areas that touch in any snapshot before 2000 differ by at
// least MIN_NEIGHBOUR_DELTA_E (CIEDE2000).
// Rule (deterministic): go through the fixture names by area, largest first; identity colours (lineages,
// modern states) are fixed; a computed key takes the first palette index, starting at its hash slot and going
// up (mod the palette size), whose colour is far enough from all its already-coloured neighbours. Only keys
// that move from their hash slot are written. When no index works, the key keeps the one with the largest
// least difference and is printed (the neighbour test then lists it).
// Inputs: test/fixtures/colours/names-all.json and neighbours-all.json (scripts/colours/extract.mjs).
// Usage: node scripts/colours/repair.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MIN_NEIGHBOUR_DELTA_E, deltaE2000 } from '../../src/era-styles/countries.js';
import { COMPUTED, fnv1a, identityOf, identitySourceOf } from '../../src/era-styles/identity.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB = join(HERE, '..', '..');
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const COMPUTED_PREFIX = 'computed:';
const byCodeUnits = (x, y) => (x < y ? -1 : x > y ? 1 : 0);

/** Computed key -> the areas that touch it (each { name, ruler }), from the fixture pairs
 *  [a, b, count, [[ruler of a, ruler of b], ...]]. */
export function touchingByKey(pairs) {
  const touching = new Map();
  const add = (f, other) => {
    const source = identitySourceOf(f);
    if (!source.startsWith(COMPUTED_PREFIX)) return;
    const key = source.slice(COMPUTED_PREFIX.length);
    if (!touching.has(key)) touching.set(key, []);
    touching.get(key).push(other);
  };
  for (const [a, b, , rulers] of pairs) {
    for (const [ra, rb] of rulers) {
      const fa = { name: a, ruler: ra }, fb = { name: b, ruler: rb };
      const [sa, sb] = [identitySourceOf(fa), identitySourceOf(fb)];
      // Peoples have no colour; areas of one colour source share it on purpose.
      if (!sa || !sb || sa === sb) continue;
      add(fa, fb);
      add(fb, fa);
    }
  }
  return touching;
}

/** Palette index of every computed key, by the repair rule; returns { index, unsolved }. */
export function repair(names, pairs) {
  const touching = touchingByKey(pairs);
  // Code-unit order (not localeCompare), so the output does not depend on the machine's locale.
  const order = [...names].sort((x, y) => y.areaKm2 - x.areaKm2 || byCodeUnits(x.name, y.name)).map((n) => n.name);
  const inOrder = new Set(order);
  for (const key of [...touching.keys()].sort()) if (!inOrder.has(key)) order.push(key);
  const index = new Map();
  const unsolved = [];
  // Every key is once in `order` (fixture names are distinct; the others are added only when missing).
  for (const key of order) {
    if (!touching.has(key)) continue;
    // The colours of the neighbours known so far: identity colours, and computed keys already placed.
    const colours = [];
    for (const f of touching.get(key)) {
      const source = identitySourceOf(f);
      if (!source.startsWith(COMPUTED_PREFIX)) {
        colours.push(identityOf(f).colour);
        continue;
      }
      const other = source.slice(COMPUTED_PREFIX.length);
      if (index.has(other)) colours.push(COMPUTED[index.get(other)]);
    }
    const slot = fnv1a(key) % COMPUTED.length;
    let best = slot, bestLeast = -1;
    for (let step = 0; step < COMPUTED.length; step++) {
      const i = (slot + step) % COMPUTED.length;
      const least = Math.min(Infinity, ...colours.map((c) => deltaE2000(COMPUTED[i], c)));
      if (least >= MIN_NEIGHBOUR_DELTA_E) {
        best = i;
        bestLeast = least;
        break;
      }
      if (least > bestLeast) [best, bestLeast] = [i, least];
    }
    if (bestLeast < MIN_NEIGHBOUR_DELTA_E) unsolved.push(`${key}: ${bestLeast.toFixed(1)}`);
    index.set(key, best);
  }
  return { index, unsolved };
}

function main() {
  const fixtures = join(WEB, 'test', 'fixtures', 'colours');
  const { names } = readJson(join(fixtures, 'names-all.json'));
  const { pairs } = readJson(join(fixtures, 'neighbours-all.json'));
  const { index, unsolved } = repair(names, pairs);
  const repairs = {};
  for (const key of [...index.keys()].sort()) {
    if (index.get(key) !== fnv1a(key) % COMPUTED.length) repairs[key] = index.get(key);
  }
  writeFileSync(join(WEB, 'src', 'era-styles', 'colour-repairs.json'), `${JSON.stringify(repairs, null, 1)}\n`);
  console.log(`${index.size} computed keys touch others, ${Object.keys(repairs).length} repaired, ${unsolved.length} unsolved`);
  for (const u of unsolved) console.log(`  unsolved ${u}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
