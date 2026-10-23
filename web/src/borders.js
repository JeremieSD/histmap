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

/**
 * The border archives (Plan K) of each snapshot: `archive(year, part)` gives the `pmtiles://` URL of the
 * archive after `openArchive(url)` has opened it. Keeps the last `cacheSize` opens and shares the opens
 * that run; a failed open is not kept, so the next call tries again. `onEvict(url)` is called for an archive
 * that leaves the cache (once its open ended, and only if it did not open again since); an archive for which
 * `inUse(url)` is true does not leave (the next least recently used one goes), so the cache can be larger
 * than `cacheSize` while archives show.
 */
export function createBorderStore(fetchJson, base, openArchive, cacheSize = 32, { onEvict = () => {}, inUse = () => false } = {}) {
  const opens = new Map(); // archive URL -> Promise of its open, least recently used first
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

  function open(url) {
    let p = opens.get(url);
    if (p) opens.delete(url);
    else {
      p = Promise.resolve().then(() => openArchive(url));
      p.catch(() => {
        if (opens.get(url) === p) opens.delete(url);
      });
    }
    opens.set(url, p); // most recently used goes last
    evict();
    return p;
  }

  /** Removes the least recently used archives that are not in use until the cache has `cacheSize` of them. */
  function evict() {
    for (const [url, p] of opens) {
      if (opens.size <= cacheSize) return;
      if (inUse(url)) continue;
      opens.delete(url);
      // why: after the open, so an open that ends later adds nothing; not if it opened again (the new open uses it)
      p.then(() => { if (!opens.has(url)) onEvict(url); }, () => {});
    }
  }

  async function urlOf(year, part) {
    if (part !== 'lines' && part !== 'areas') throw new Error(`unknown border part ${part}`);
    const e = (await entries()).find((x) => x.year === year);
    if (!e) throw new Error(`no border snapshot for ${year}`);
    return `${base}borders/${e[`${part}Tiles`]}`;
  }

  return {
    /** Snapshot years, ascending. */
    async years() {
      return (await entries()).map((e) => e.year);
    },
    /** The `pmtiles://` URL of the snapshot archive at `year`, once it is open; `part` is 'lines' (borders and
     *  names) or 'areas' (fills). */
    async archive(year, part) {
      const url = await urlOf(year, part);
      await open(url);
      return `pmtiles://${url}`;
    },
    /** The URL of the snapshot archive at `year` (not opened). */
    url: urlOf,
  };
}
