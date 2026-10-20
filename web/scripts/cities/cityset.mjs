// The city set for era city names (spec 4.1): Earth items of the groups Settlements and Archaeological
// Sites whose Wikidata class is a city, town or municipality (or that are a country's
// capital), by importance, linked to Pleiades places.
import { asyncBufferFromFile, parquetReadObjects } from 'hyparquet';
import { compressors } from 'hyparquet-compressors';
import { pleiadesForms } from './names.mjs';

/** Wikidata classes of a city: city or town, city, town, ancient city. A P31 value that reaches one of
 *  these through P279 (subclass of) passes the class test. Human settlement (Q486972) is not used: it
 *  lets in villages with many bot-made Wikipedia articles. */
export const CITY_CLASSES = ['Q7930989', 'Q515', 'Q3957', 'Q15661340'];
/** Municipality: many large cities have only a local class as P31 (comune of Italy, commune of
 *  France, municipality of Spain or Romania), which reaches municipality but not city. */
export const MUNICIPALITY_CLASSES = ['Q15284'];
/** A municipality class that also reaches one of these is an area, not a town: county, first- and
 *  second-level administrative division (US counties reach municipality). */
export const AREA_CLASSES = ['Q28575', 'Q10864048', 'Q13220204'];
/** Country, historical country, sovereign state: their capitals (P36) are always in the set. */
export const COUNTRY_CLASSES = ['Q6256', 'Q3024240', 'Q3624078'];
/** Direct P31 values of a former place: ancient city, former settlement, archaeological site. */
export const FORMER_CLASSES = ['Q15661340', 'Q22674925', 'Q839954'];
const REPORT_REJECTED = 50;
const EARTH = 2;
const SETTLEMENTS = 0; // group indexes: order of builder/groups.toml
const ARCHAEOLOGY = 3;
const NAME_KM = 10; // same name closer than this: one city
const ANCIENT_KM = 5; // abandoned or archaeological city closer than this to a living city: same place

/** Name key for comparisons: lower case, no accents. */
const nameKey = (s) => (s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Great-circle distance in km. */
function km(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** Smallest of the known (non-null) years, else null. */
function earliest(...years) {
  const known = years.filter((y) => y !== null && y !== undefined);
  return known.length ? Math.min(...known) : null;
}

const byImportance = (a, b) => b.importance - a.importance || Number(a.qid.slice(1)) - Number(b.qid.slice(1));

/** The items of `items.parquet` (built by builder/): qid, label, lon, lat, globe, start/end year, importance, group. */
export async function readItems(path) {
  const file = await asyncBufferFromFile(path);
  const columns = ['qid', 'label', 'lat', 'lon', 'globe', 'start_year', 'end_year', 'importance', 'group'];
  return parquetReadObjects({ file, compressors, columns });
}

/**
 * Class test: `isCity(p31Values)` is true when one value reaches a target class in at most `maxDepth`
 * P279 steps. `isCity.prepare(classes)` loads the P279 parents of many classes level by level in
 * large batches, so the test itself then needs (almost) no requests.
 */
export function createClassTest(wikidata, { targets = CITY_CLASSES, maxDepth = 8 } = {}) {
  const goal = new Set(targets);
  const parents = new Map(); // class → its P279 values
  const memo = new Map(); // class → reaches a target

  async function loadParents(classes) {
    const need = [...new Set(classes)].filter((c) => !parents.has(c) && !goal.has(c));
    if (!need.length) return;
    const got = await wikidata.entities(need);
    for (const c of need) parents.set(c, got.get(c)?.claims.P279 ?? []);
  }

  async function reaches(start) {
    if (memo.has(start)) return memo.get(start);
    let found = goal.has(start);
    let frontier = [start];
    const seen = new Set(frontier);
    for (let depth = 0; depth < maxDepth && !found && frontier.length; depth++) {
      await loadParents(frontier);
      const next = [];
      for (const c of frontier) {
        for (const p of parents.get(c) ?? []) {
          if (goal.has(p)) found = true;
          if (!seen.has(p)) {
            seen.add(p);
            next.push(p);
          }
        }
      }
      frontier = next;
    }
    memo.set(start, found);
    return found;
  }

  const isCity = async (classes) => {
    for (const c of classes) if (await reaches(c)) return true;
    return false;
  };
  isCity.prepare = async (classes) => {
    let frontier = [...new Set(classes)].filter((c) => !memo.has(c));
    const seen = new Set(frontier);
    for (let depth = 0; depth < maxDepth && frontier.length; depth++) {
      await loadParents(frontier);
      frontier = frontier.flatMap((c) => parents.get(c) ?? []).filter((p) => !goal.has(p) && !seen.has(p));
      frontier = [...new Set(frontier)];
      for (const p of frontier) seen.add(p);
    }
  };
  return isCity;
}

/**
 * City test for one item's P31 values: true when a value reaches a CITY_CLASSES class, or reaches
 * municipality and no AREA_CLASSES class. `prepare(classes)` loads the classes in large batches.
 */
export function createCityTest(wikidata, { maxDepth = 8 } = {}) {
  const city = createClassTest(wikidata, { targets: CITY_CLASSES, maxDepth });
  const municipality = createClassTest(wikidata, { targets: MUNICIPALITY_CLASSES, maxDepth });
  const area = createClassTest(wikidata, { targets: AREA_CLASSES, maxDepth });
  const isCity = async (classes) => {
    for (const c of classes) {
      if (await city([c])) return true;
      if ((await municipality([c])) && !(await area([c]))) return true;
    }
    return false;
  };
  isCity.prepare = async (classes) => {
    for (const t of [city, municipality, area]) await t.prepare(classes);
  };
  return isCity;
}

/**
 * One city per place, most important first: drops a repeated QID, merges a city into a more important
 * one of the same name within 10 km, and merges an ancient city (abandoned or archaeological) into a
 * more important living city within 5 km (for example Byzantium into Istanbul). The kept city takes
 * the Pleiades link it lacks and the earlier `from` and `start`.
 */
export function dedupe(cities) {
  const kept = [];
  const qids = new Set();
  const byName = new Map(); // name key → kept cities
  for (const c of [...cities].sort(byImportance)) {
    if (qids.has(c.qid)) continue;
    qids.add(c.qid);
    const key = nameKey(c.label);
    const twin =
      (byName.get(key) ?? []).find((k) => km(k, c) < NAME_KM) ??
      (c.ancient ? kept.find((k) => !k.ancient && km(k, c) < ANCIENT_KM) : undefined);
    if (twin) {
      twin.pleiades ??= c.pleiades;
      twin.from = earliest(twin.from, c.from);
      twin.start = earliest(twin.start, c.start);
      continue;
    }
    const city = { ...c };
    kept.push(city);
    byName.set(key, [...(byName.get(key) ?? []), city]);
  }
  return kept;
}

/**
 * Checked cities near each city (cleanup ruling): `Map<qid, [qid of a city of the checked table within
 * `maxKm` km, not itself]>`, for the cities that have one. In the years the checked city has a name, the
 * other city shows no label (`names.mjs` `shadowed`): one name per place (Edo next to Tokyo, Pataliputra
 * next to Patna). Only a `former` city can be such a twin; a living city is a place of its own, also
 * without a Wikidata start year (Neuss next to Duesseldorf, Nanterre next to Paris, Zhuhai next to Macau).
 */
export function curatedTwins(cities, curated, maxKm = NAME_KM) {
  const checked = cities.filter((c) => curated.has(c.qid));
  const twins = new Map();
  for (const c of cities) {
    if (!c.former) continue;
    const near = checked.filter((k) => k.qid !== c.qid && km(k, c) < maxKm).map((k) => k.qid);
    if (near.length) twins.set(c.qid, near);
  }
  return twins;
}

/** Copies of `cities` in importance order with `rank` 1–4: rank r for the share of cities up to
 *  `quantiles[r - 1]` (default top 5 % → 1, next 15 % → 2, next 30 % → 3, rest → 4). */
export function assignRanks(cities, quantiles = [0.05, 0.2, 0.5]) {
  const sorted = [...cities].sort(byImportance);
  return sorted.map((c, k) => ({ ...c, rank: 1 + quantiles.filter((q) => (k + 1) / sorted.length > q).length }));
}

/** Pleiades place ID for an item: its Wikidata P1584, else a place with the same name within 10 km. */
function pleiadesOf(item, entity, pleiades, placesByName) {
  const linked = (entity.claims.P1584 ?? []).find((id) => pleiades.has(id));
  if (linked) return linked;
  let best = null;
  for (const id of placesByName.get(nameKey(item.label)) ?? []) {
    const d = km(item, pleiades.get(id));
    if (d < NAME_KM && (!best || d < best.d)) best = { id, d };
  }
  return best?.id ?? null;
}

/** Name key → Pleiades place IDs (title and all names). */
function indexPleiades(pleiades) {
  const index = new Map();
  for (const [id, p] of pleiades) {
    for (const key of new Set([p.title, ...p.names.map((n) => n.name)].map(nameKey))) {
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(id);
    }
  }
  return index;
}

/** Logs the most important rejected candidates that have no country or large-area class. */
async function logRejected(rejected, isArea, wikidata, log) {
  const shown = [];
  for (const [r, entity] of [...rejected].sort((a, b) => byImportance(a[0], b[0]))) {
    if (shown.length >= REPORT_REJECTED) break;
    const p31 = entity.claims.P31 ?? [];
    if (!(await isArea(p31))) shown.push([r, p31]);
  }
  const classes = await wikidata.entities(shown.flatMap(([, p31]) => p31));
  log(`rejected: ${rejected.length} candidates; the ${shown.length} most important that are not countries or large areas:`);
  for (const [r, p31] of shown) {
    const names = p31.map((c) => classes.get(c)?.labels.en ?? c).join('; ');
    log(`  ${r.importance} ${r.qid} ${r.label} [${names || 'no P31'}]`);
  }
}

/**
 * The city set (spec 4.1): candidates by importance, asked from Wikidata in chunks until `target`
 * cities pass the city test (or are the capital, P36, of a country item among the candidates, or are
 * in `always`, for example the QIDs of the checked name table) and dedupe. These forced cities are
 * kept also beyond the target and without the class test, when they are candidates. The log lists the most important rejected
 * candidates that are not countries or large areas (REPORT_REJECTED), so a gap is seen. `from` is the earliest of the item start year and the
 * earliest year of the Pleiades names that step 2 may use (`names.mjs` `pleiadesForms`, with
 * `checkedFrom`: Map qid → first year of the city's checked timeline); `start` is the item start year
 * alone (null = unknown); `to` is the item end year; `former` = a former place: archaeological, with an
 * end year, dissolved (P576) or with a P31 of FORMER_CLASSES (Edo, Pataliputra).
 * Pass `items` (rows as from readItems) or `itemsPath`. Throws when Wikidata fails, so no partial set is returned.
 */
export async function loadCitySet({
  items,
  itemsPath,
  wikidata,
  pleiades = new Map(),
  target = 5000,
  chunk = 2000,
  quantiles,
  always = [],
  checkedFrom = new Map(),
  log = () => {},
}) {
  const rows = items ?? (await readItems(itemsPath));
  const candidates = rows
    .filter((r) => (r.group === SETTLEMENTS || r.group === ARCHAEOLOGY) && (r.globe ?? EARTH) === EARTH)
    .map((r) => ({ ...r, qid: `Q${r.qid}` }))
    .sort(byImportance);
  const isCity = createCityTest(wikidata);
  const isCountry = createClassTest(wikidata, { targets: COUNTRY_CLASSES });
  const isArea = createClassTest(wikidata, { targets: [...COUNTRY_CLASSES, ...AREA_CLASSES] });
  const placesByName = indexPleiades(pleiades);
  const forced = new Set(always); // and the capitals found on the way
  const accepted = [];
  const rejected = []; // [item, entity]
  const cityOf = (r, entity) => {
    const pid = pleiadesOf(r, entity, pleiades, placesByName);
    const start = r.start_year ?? null;
    const forms = pid ? pleiadesForms(pleiades.get(pid), { start, checkedFrom: checkedFrom.get(r.qid) ?? null }) : [];
    return {
      qid: r.qid,
      label: r.label,
      lon: r.lon,
      lat: r.lat,
      importance: r.importance,
      from: earliest(start, ...forms.map((n) => n.from)),
      start,
      to: r.end_year ?? null,
      pleiades: pid,
      ancient: r.group === ARCHAEOLOGY || r.end_year != null,
      former:
        r.group === ARCHAEOLOGY ||
        r.end_year != null ||
        (entity.claims.P576?.length ?? 0) > 0 ||
        (entity.claims.P31 ?? []).some((c) => FORMER_CLASSES.includes(c)),
    };
  };
  let processed = 0;
  let cities = [];
  for (let i = 0; i < candidates.length && cities.length < target; i += chunk) {
    const part = candidates.slice(i, i + chunk);
    const entities = await wikidata.entities(part.map((r) => r.qid));
    const classes = [...entities.values()].flatMap((e) => e.claims.P31 ?? []);
    await isCity.prepare(classes);
    await isCountry.prepare(classes);
    for (const e of entities.values()) {
      if (await isCountry(e.claims.P31 ?? [])) for (const c of e.claims.P36 ?? []) forced.add(c);
    }
    for (const r of part) {
      const entity = entities.get(r.qid);
      if (!entity) continue;
      if (forced.has(r.qid) || (await isCity(entity.claims.P31 ?? []))) accepted.push(cityOf(r, entity));
      else rejected.push([r, entity]);
    }
    // A capital whose country came in a later chunk.
    for (let k = rejected.length - 1; k >= 0; k--) {
      if (forced.has(rejected[k][0].qid)) accepted.push(cityOf(...rejected.splice(k, 1)[0]));
    }
    processed = i + part.length;
    cities = dedupe(accepted);
    log(`cities: ${cities.length} from ${processed} candidates (importance ≥ ${part.at(-1).importance})`);
  }
  // Forced cities below the last chunk.
  const taken = new Set(accepted.map((c) => c.qid));
  const late = candidates.slice(processed).filter((r) => forced.has(r.qid) && !taken.has(r.qid));
  if (late.length) {
    const entities = await wikidata.entities(late.map((r) => r.qid));
    for (const r of late) if (entities.has(r.qid)) accepted.push(cityOf(r, entities.get(r.qid)));
    cities = dedupe(accepted);
  }
  await logRejected(rejected, isArea, wikidata, log);
  const forcedCount = cities.filter((c) => forced.has(c.qid)).length;
  const others = new Set(cities.filter((c) => !forced.has(c.qid)).slice(0, Math.max(0, target - forcedCount)));
  cities = cities.filter((c) => forced.has(c.qid) || others.has(c));
  return assignRanks(cities, quantiles).map((c) => ({
    id: c.qid,
    qid: c.qid,
    label: c.label,
    lon: c.lon,
    lat: c.lat,
    from: c.from,
    start: c.start,
    to: c.to,
    rank: c.rank,
    pleiades: c.pleiades,
    former: c.former,
  }));
}
