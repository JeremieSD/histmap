// Client-side place search over cities, provinces, countries, loaded markers, and the global search index.
import { formatDates } from './years.js';

export function normalizeQuery(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function matchScore(candidate, q) {
  if (!candidate) return 0;
  if (candidate === q) return 4;
  if (candidate.startsWith(q)) return 3;
  if (candidate.includes(` ${q}`) || candidate.includes(`-${q}`)) return 2;
  if (candidate.includes(q)) return 1;
  return 0;
}

const covers = (r, year) => (r.from === null || r.from <= year) && (r.to === null || year <= r.to);

/**
 * Parses compact tuples `[qid, name, titleOrNull, lat, lon, s, e, g, i]` from `search.json`
 * and pre-normalizes strings for sub-millisecond filtering.
 */
export function parseSearchIndex(json) {
  if (!Array.isArray(json)) return [];
  const out = [];
  for (const row of json) {
    if (!Array.isArray(row) || row.length < 9) continue;
    const [qid, name, title, lat, lon, s, e, g, i] = row;
    if (typeof name !== 'string' || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const fullTitle = typeof title === 'string' && title ? title : name;
    out.push({
      qid,
      name,
      title: fullTitle,
      normName: normalizeQuery(name),
      normTitle: fullTitle !== name ? normalizeQuery(fullTitle) : '',
      lat,
      lon,
      s: Number.isFinite(s) ? s : null,
      e: Number.isFinite(e) ? e : null,
      g: Number.isInteger(g) ? g : 10,
      i: Number.isFinite(i) ? i : 0,
    });
  }
  return out;
}

/**
 * Returns `{ from, to }` if `item` is dated and outside `[from, to]`, else `null`.
 */
export function rangeForItem(item, from, to, minYear = -2999, maxYear = new Date().getFullYear()) {
  if (!item || item.s === null || item.s === undefined) return null;
  const s = item.s;
  const e = item.e ?? null;
  const lower = from <= minYear ? -1_000_000 : from;
  if (s <= to && (e === null || e >= lower)) return null; // already visible
  if (s > maxYear) return null; // future item handled separately
  const start = Math.max(minYear, Math.min(maxYear, s));
  const end = e === null ? Math.min(maxYear, Math.max(start + 100, start)) : Math.max(start, Math.min(maxYear, e));
  if (end - start < 100) {
    const pad = Math.ceil((100 - (end - start)) / 2);
    return { from: Math.max(minYear, start - pad), to: Math.min(maxYear, end + pad) };
  }
  return { from: start, to: end };
}

/**
 * Searches loaded cities, provinces, current border country names, the global search index, and visible markers.
 * Returns up to `limit` results sorted by relevance.
 */
export function searchPlaces(
  query,
  { cities = [], provinces = [], countries = [], features = [], index = [], groupNameOf = () => 'Place', year = 2026 } = {},
  limit = 10,
) {
  const q = normalizeQuery(query);
  if (q.length < 2) return [];

  const hits = [];
  const seen = new Set();

  for (const c of cities) {
    if (!Number.isFinite(c?.lat) || !Number.isFinite(c?.lon)) continue;
    let best = 0;
    let matchedName = null;
    const current = c.names?.find((r) => covers(r, year))?.name ?? null;
    const candidates = [c.en, current, ...(c.names ?? []).map((r) => r.name)].filter(Boolean);
    for (const raw of candidates) {
      const s = matchScore(normalizeQuery(raw), q);
      if (s > best) {
        best = s;
        matchedName = raw;
      }
    }
    if (!best) continue;
    const display = current || c.en || matchedName;
    const qidNum = /^Q(\d+)$/.exec(String(c.id ?? ''))?.[1];
    const key = qidNum ? `item:${qidNum}` : `city:${c.lat.toFixed(2)},${c.lon.toFixed(2)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const alias = matchedName && normalizeQuery(matchedName) !== normalizeQuery(display) ? ` (${matchedName})` : '';
    const rankBonus = Math.max(0, 5 - (c.rank ?? 4)) * 0.15;
    hits.push({
      score: best + 0.5 + rankBonus,
      name: `${display}${alias}`,
      subtitle: 'City',
      lat: c.lat,
      lon: c.lon,
      zoom: 6,
    });
  }

  for (const p of provinces) {
    if (!Number.isFinite(p?.lat) || !Number.isFinite(p?.lon)) continue;
    let best = 0;
    let matchedName = null;
    const current = p.names?.find((r) => covers(r, year))?.name ?? null;
    const candidates = [p.en, current, ...(p.names ?? []).map((r) => r.name)].filter(Boolean);
    for (const raw of candidates) {
      const s = matchScore(normalizeQuery(raw), q);
      if (s > best) {
        best = s;
        matchedName = raw;
      }
    }
    if (!best) continue;
    const display = p.en || current || matchedName;
    const key = `prov:${p.id ?? `${p.lat.toFixed(2)},${p.lon.toFixed(2)}`}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push({
      score: best + 0.25,
      name: display,
      subtitle: 'Region',
      lat: p.lat,
      lon: p.lon,
      zoom: 5,
    });
  }

  for (const c of countries) {
    if (!Number.isFinite(c?.lat) || !Number.isFinite(c?.lon)) continue;
    let best = 0;
    for (const raw of [c.name, c.en].filter(Boolean)) {
      best = Math.max(best, matchScore(normalizeQuery(raw), q));
    }
    if (!best) continue;
    const display = c.en || c.name;
    const key = `country:${normalizeQuery(display)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push({
      score: best + 0.35,
      name: display,
      subtitle: 'State',
      lat: c.lat,
      lon: c.lon,
      zoom: 4,
    });
  }

  for (const item of index) {
    const best = Math.max(matchScore(item.normName, q), item.normTitle ? matchScore(item.normTitle, q) : 0);
    if (!best) continue;
    const key = `item:${item.qid}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const dates = formatDates(item.s, item.e);
    const group = groupNameOf(item.g);
    hits.push({
      score: best + Math.min(0.45, item.i / 150),
      name: item.name,
      subtitle: dates === 'Undated' ? group : `${group} · ${dates}`,
      lat: item.lat,
      lon: item.lon,
      zoom: 7,
      qid: item.qid,
      title: item.title,
      s: item.s,
      e: item.e,
      g: item.g,
    });
  }

  for (const f of features) {
    const coords = f?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const props = f.properties ?? {};
    const label = props.label ?? props.title;
    if (!label) continue;
    const best = Math.max(matchScore(normalizeQuery(label), q), matchScore(normalizeQuery(props.title), q));
    if (!best) continue;
    const key = `item:${props.qid ?? `${coords[1].toFixed(3)},${coords[0].toFixed(3)}`}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const dates = formatDates(props.s, props.e);
    const group = f._groupName ?? groupNameOf(props.g);
    hits.push({
      score: best + (props.i ? Math.min(0.4, props.i / 150) : 0),
      name: label,
      subtitle: dates === 'Undated' ? group : `${group} · ${dates}`,
      lat: coords[1],
      lon: coords[0],
      zoom: 7,
      s: props.s ?? null,
      e: props.e ?? null,
      g: props.g,
      feature: f,
    });
  }

  hits.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return hits.slice(0, limit).map(({ score: _score, ...rest }) => rest);
}
