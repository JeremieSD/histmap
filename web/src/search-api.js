// Client of the search API (/api/search, /api/item). Every failure gives null: the caller keeps its local results.

const API_LIMIT = 25; // the most rows the API gives; searchPlaces then cuts to its own limit

/** One API row as a search.json tuple `[qid, name, titleOrNull, lat, lon, s, e, g, i]` (for parseSearchIndex). */
const toTuple = (r) => [r.qid, r.name, r.title === r.name ? null : r.title ?? null, r.lat, r.lon, r.s ?? null, r.e ?? null, r.g, r.i ?? 0];

/**
 * `base`: the API root (e.g. "/api"); empty = no API. `version`: the data version, sent as `v=` (a cache key).
 * `search(q, globe)` gives tuples or null; a new search aborts the one before (that one gives null).
 * `item(qid)` gives `{ qid, name, title, lat, lon, s, e, g, globe }` or null.
 * `timeoutMs`: time limit of one search (1500 ms); `itemTimeoutMs`: time limit of one item (5000 ms).
 */
export function createSearchApi({ base, version = '', fetchFn = fetch, timeoutMs = 1500, itemTimeoutMs = 5000 } = {}) {
  const root = String(base ?? '').replace(/\/+$/, '');
  let current = null; // the AbortController of the search in progress

  const urlOf = (path, params = {}) => {
    const p = new URLSearchParams(params);
    if (version) p.set('v', version);
    const qs = p.toString();
    return `${root}${path}${qs ? `?${qs}` : ''}`;
  };

  async function getJson(url, controller, ms) {
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      const res = await fetchFn(url, { signal: controller.signal });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null; // network error, time out or abort
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async search(q, globe) {
      if (!root) return null;
      current?.abort();
      const controller = new AbortController();
      current = controller;
      const rows = await getJson(urlOf('/search', { q, globe, limit: String(API_LIMIT) }), controller, timeoutMs);
      if (current === controller) current = null;
      if (controller.signal.aborted || !Array.isArray(rows)) return null;
      return rows.map(toTuple);
    },
    async item(qid) {
      if (!root) return null;
      const m = /^Q?(\d{1,12})$/.exec(String(qid ?? ''));
      if (!m) return null;
      const row = await getJson(urlOf(`/item/Q${Number(m[1])}`), new AbortController(), itemTimeoutMs);
      return row && typeof row === 'object' && !Array.isArray(row) ? row : null;
    },
  };
}
