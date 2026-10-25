// The number of MapLibre workers, the threads that parse the tiles.

/** Half the logical processors, at least 1 and at most 4. why: MapLibre 6 uses one worker (Safari: up to 3), so
 *  the tiles of an era change (borders, fills, markers, city names) are parsed one after another; more than 4
 *  workers each hold a copy of the style for little gain. Without a number from the browser, 2. */
export function workerCountFor(hardwareConcurrency = 4) {
  return Math.max(1, Math.min(4, Math.floor(hardwareConcurrency / 2)));
}
