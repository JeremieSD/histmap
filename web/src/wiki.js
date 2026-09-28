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

/** Never throws. Returns null when the summary cannot be loaded. */
export async function fetchSummary(title, fetchFn = fetch) {
  try {
    const res = await fetchFn(summaryUrl(title), { headers: { accept: 'application/json' } });
    if (!res.ok) return null;
    const j = await res.json();
    return {
      extract: j.extract ?? '',
      thumbnail: j.thumbnail?.source ?? null,
      url: j.content_urls?.desktop?.page ?? articleUrl(title),
    };
  } catch {
    return null;
  }
}
