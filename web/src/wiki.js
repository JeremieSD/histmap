// Wikipedia URLs and the page summary (spec 5.6).
const WIKI = 'https://en.wikipedia.org';

function encodeTitle(title) {
  return encodeURIComponent(title.replaceAll(' ', '_'));
}

export function summaryUrl(title) {
  return `${WIKI}/api/rest_v1/page/summary/${encodeTitle(title)}`;
}

export function articleUrl(title) {
  return `${WIKI}/wiki/${encodeTitle(title)}`;
}

const summaryCaches = new WeakMap();

function cacheFor(fetchFn) {
  let map = summaryCaches.get(fetchFn);
  if (!map) {
    map = new Map();
    summaryCaches.set(fetchFn, map);
  }
  return map;
}

/** Never throws. Returns null when the summary cannot be loaded. Caches successful results per fetch implementation. */
export async function fetchSummary(title, fetchFn = fetch) {
  const cache = cacheFor(fetchFn);
  if (cache.has(title)) return cache.get(title);
  try {
    const res = await fetchFn(summaryUrl(title), { headers: { accept: 'application/json' } });
    if (!res.ok) return null;
    const j = await res.json();
    const summary = {
      extract: j.extract ?? '',
      thumbnail: j.thumbnail?.source ?? null,
      url: j.content_urls?.desktop?.page ?? articleUrl(title),
    };
    cache.set(title, summary);
    return summary;
  } catch {
    return null;
  }
}
