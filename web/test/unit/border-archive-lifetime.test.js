// A bug that the Lean proof found (proofs/Histmap/BorderSwap.lean, `archive_closed_while_shown`). These tests fail on
// the present code. They run the real createBorderStore in the order of syncBorders in main.js: the task calls
// `borders.archive` for each role, waits for all of them, and only then puts the URLs in the slots. Until then
// `inUse` (borderArchivesOnMap in main.js) does not know the URLs, so the store can close an archive that the task
// holds. The task then shows a closed archive: pmtiles makes a new instance that does not use the range cache.
import { describe, expect, it } from 'vitest';
import { createBorderStore } from '../../src/borders.js';

const tick = () => new Promise((r) => setTimeout(r, 0));
const urlOf = (i) => `borders/tiles/${i}.lines.pmtiles`;
const PMTILES = 'pmtiles://';

/** The real store with the wiring of main.js: `protocol` as in closeBorderArchive, `onMap` as the slots. */
function setup(archives, cacheSize) {
  const protocol = new Set();
  const onMap = new Set();
  const ends = new Map(); // URL -> ends its open
  const fetchJson = async () => Array.from({ length: archives }, (_, i) => ({ year: i, linesTiles: `tiles/${i}.lines.pmtiles` }));
  const openArchive = (url) => new Promise((resolve) => {
    ends.set(url, () => {
      protocol.add(url);
      resolve();
    });
  });
  const store = createBorderStore(fetchJson, '', openArchive, cacheSize, {
    onEvict: (url) => protocol.delete(url),
    inUse: (url) => onMap.has(url),
  });
  return { store, protocol, onMap, ends };
}

/** The trace of the proof: a task opens two archives; the first ends and the second is slow; `others` other opens come. */
async function run(cacheSize, others) {
  const { store, protocol, onMap, ends } = setup(others + 2, cacheSize);
  const task = Promise.all([store.archive(0, 'lines'), store.archive(1, 'lines')]);
  await tick();
  ends.get(urlOf(0))();
  await tick();
  for (let i = 0; i < others; i++) {
    const other = store.archive(i + 2, 'lines'); // as the prefetch chain does
    await tick();
    ends.get(urlOf(i + 2))();
    await other;
    await tick();
  }
  ends.get(urlOf(1))();
  const urls = await task;
  for (const url of urls) onMap.add(url.slice(PMTILES.length)); // setBorderTiles: slot.url = url
  await tick();
  return { protocol, onMap };
}

describe('border archive lifetime (goal c of the Lean proof)', () => {
  // A known latent fault, with no path from the present callers (see the Lean file): it.fails until a repair.
  it.fails('does not close an archive that a running syncBorders holds (cache size 2, as in the Lean trace)', async () => {
    const { protocol, onMap } = await run(2, 1);
    for (const url of onMap) expect(protocol.has(url), `${url} is on the map and closed`).toBe(true);
  });

  // A known latent fault, with no path from the present callers (see the Lean file): it.fails until a repair.
  it.fails('does not close it with the default cache size either (32 other opens while the task waits)', async () => {
    const { protocol, onMap } = await run(undefined, 32);
    for (const url of onMap) expect(protocol.has(url), `${url} is on the map and closed`).toBe(true);
  });
});
