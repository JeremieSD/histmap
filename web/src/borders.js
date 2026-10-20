// Historical border snapshots: pick the snapshot years for a time range and load them (cached).

/** The latest snapshot year <= `year`; the first one if `year` is earlier. `years` is sorted ascending. */
export function snapshotFor(years, year) {
  let found = years[0];
  for (const y of years) {
    if (y > year) break;
    found = y;
  }
  return found;
}

/** Snapshots for the range [from, to]; `start` is null when it equals `end`. */
export function bordersFor(years, from, to) {
  const end = snapshotFor(years, to);
  const start = snapshotFor(years, from);
  return { start: start === end ? null : start, end };
}

/** Loads border files through `fetchJson`; keeps the last `cacheSize` files and shares in-flight loads. */
export function createBorderStore(fetchJson, base, cacheSize = 8) {
  const files = new Map(); // file -> Promise, least recently used first
  let indexPromise = null;

  function entries() {
    if (!indexPromise) {
      const p = fetchJson(`${base}borders/index.json`);
      indexPromise = p;
      p.catch(() => {
        if (indexPromise === p) indexPromise = null;
      });
    }
    return indexPromise;
  }

  function file(name) {
    let p = files.get(name);
    if (p) files.delete(name);
    else {
      p = fetchJson(`${base}borders/${name}`);
      p.catch(() => {
        if (files.get(name) === p) files.delete(name);
      });
    }
    files.set(name, p); // most recently used goes last
    while (files.size > cacheSize) files.delete(files.keys().next().value);
    return p;
  }

  return {
    /** Snapshot years, ascending. */
    async years() {
      return (await entries()).map((e) => e.year);
    },
    /** The FeatureCollection of the snapshot at `year`; `part` is 'lines' (borders and names) or 'areas' (fills). */
    async load(year, part) {
      if (part !== 'lines' && part !== 'areas') throw new Error(`unknown border part ${part}`);
      const e = (await entries()).find((x) => x.year === year);
      if (!e) throw new Error(`no border snapshot for ${year}`);
      return file(e[part]);
    },
  };
}
