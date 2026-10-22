// Provinces of the modern map (plan H, spec section 5): the first level under each state, from Natural
// Earth admin-1 units merged by `merge.json`, with the local name that the controlling state uses
// (plain Latin letters, no generic words) and the boundary lines between provinces of one country.
import polylabel from 'polylabel';
import { borderLines, polygonAreaKm2 } from '../borders/lib.mjs';
import { acceptedName, labelIn, languagesOf } from '../cities/names.mjs';

const round = (v) => Math.round(v * 1e4) / 1e4;

/**
 * The province of a Natural Earth admin-1 unit (`props` = its properties): `{ key, adm0, qid, merged }`.
 * A country with a rule in `rules.merge` groups its units by the rule's field (`byName` first: a unit
 * that the field puts in a wrong group; then `map`: field value → group), and the group's QID comes
 * from the rule's `qids`. Other units are their own province, with the QID of `rules.unitQids` (by
 * `adm1_code`: Natural Earth QIDs found wrong) or Natural Earth's `wikidataid`. `key` joins the country
 * code, so a wrong QID shared by units of two countries never merges them; a unit without a QID gets a
 * key from its `ne_id` and `qid` null (its lines are drawn, it has no label).
 */
export function unitGroup(props, rules) {
  const adm0 = props.adm0_a3;
  const rule = rules.merge?.[adm0];
  if (rule) {
    const value = props[rule.field];
    const group = rule.byName?.[props.name] ?? (rule.map ? rule.map[value] : value);
    const qid = group ? rule.qids[group] : undefined;
    if (qid) return { key: `${adm0}:${group}`, adm0, qid, merged: true };
  }
  const qid = rules.unitQids?.[props.adm1_code] ?? props.wikidataid ?? null;
  return { key: qid ? `${adm0}:${qid}` : `${adm0}:ne${props.ne_id}`, adm0, qid, merged: false };
}

/** Admin-1 features grouped into provinces: Map key → `{ key, adm0, qid, merged, features }`. */
export function groupUnits(features, rules) {
  const groups = new Map();
  for (const f of features) {
    const g = unitGroup(f.properties, rules);
    if (!groups.has(g.key)) groups.set(g.key, { ...g, features: [] });
    groups.get(g.key).features.push(f);
  }
  return groups;
}

/**
 * Generic words of province names (in plain letters, lower case), dropped at the start or the end of a
 * name: English and the local words of the label languages. Multi-word phrases are tried first.
 */
export const GENERIC_WORDS = [
  // English
  'province', 'oblast', 'region', 'county', 'governorate', 'state', 'prefecture', 'voivodeship', 'department',
  'autonomous community', 'autonomous region', 'autonomous republic', 'autonomous okrug', 'autonomous oblast',
  'land', 'republic', 'krai', 'okrug', 'canton', 'emirate', 'municipality',
  // Slavic and other Cyrillic labels (after romanization)
  'oblast', 'oblasti', 'oblys', 'kray', 'avtonomnyy okrug', 'avtonomnaya oblast', 'avtonomna respublika',
  'respublika', 'respublikasi', 'respublikasy', 'respublikahy', 'kraj', 'wojewodztwo', 'zupanija', 'hlavni mesto', 'samosprava',
  // Turkish and Arabic
  'il', 'ili', 'vilayeti', 'vilayet', 'muhafazat', 'muhafazah', 'wilayat', 'wilaya',
  // Romance
  'provincia', 'regione', 'region autonoma', 'regiao', 'regiao autonoma', 'departement', 'departamento',
  'comunidad autonoma', 'comunidad foral', 'judetul', 'judet', 'canton',
  // Germanic, Nordic, Baltic, Finno-Ugric, Greek, Irish
  'bundesland', 'freistaat', 'kanton', 'provinz', 'provincie', 'lan', 'fylke', 'amt', 'maakond', 'maakunta',
  'apskritis', 'planosanas regions', 'regions', 'megye', 'varmegye', 'perifereia', 'contae',
  // Districts and municipalities (countries whose first level is one of these)
  'district', 'distrikt', 'okres', 'obcina', 'opshtina', 'gouvernorat', 'mohafazat', 'mestna obcina', 'opcina', 'opstina', 'glavni grad', 'comune',
  'komuna e', 'qarku i', 'savivaldybe', 'rajono savivaldybe', 'miesto savivaldybe', 'rayon', 'rayonu', 'raion',
  'parish', 'division', 'kommune', 'lungsod ng', 'municipio', 'estado', 'thanh pho',
  'upravni okrug', 'regional corporation', 'eparchia', 'regjun', 'statisticna regija', 'statistical region',
  // Central Asia, Belarus, Kyrgyzstan, Turkmenistan
  'viloyati', 'viloyat', 'oblysy', 'oblusu', 'welayaty', 'voblasts',
  // Africa (Swahili, Moldova, Zulu/Xhosa, Hausa, Kinyarwanda, Malagasy) and Kurdish
  'mkoa', 'raionul', 'provense', 'iprovense', 'yankin', 'intara', 'faritra', 'parezgeha',
  // Saint Lucia's quarters, Singapore's districts, the Central African economic prefectures
  'quarter', 'community development council', 'economic prefecture',
];

/** Words that are generic only before a connector ("Comunidad de Madrid", but "Comunidad Valenciana";
 *  "Distrito de Lisboa", but "Distrito Federal"). */
const BEFORE_CONNECTOR = ['comunidad', 'comunitat', 'principado', 'distrito', 'district', 'territory', 'territorio'];
const CONNECTORS = new Set(['de', 'del', 'di', 'della', 'delle', 'dei', 'du', 'des', 'of', 'do', 'da', 'dos', 'das', 'la', 'the', 'ya', 'wa']);
/** Articles: a capitalised article after a dropped generic word starts the name ("Departamento de La Paz"
 *  → "La Paz"); a lower-case one is a connector ("Region de la Araucania" → "Araucania"). */
const ARTICLES = new Set(['la', 'el', 'le', 'les', 'los', 'las', 'il', 'lo']);
const dropsAsConnector = (word) => CONNECTORS.has(word.toLowerCase()) && !(ARTICLES.has(word.toLowerCase()) && word[0] !== word[0].toLowerCase());
/** Proper names that only look generic. */
const KEEP = new Set(['free state', 'republika srpska', 'republic srpska', 'distrito federal', 'federal district', 'capital district', 'distrito nacional', 'distrito capital']);

const PHRASES = [...new Set(GENERIC_WORDS)].map((p) => p.split(' ')).sort((a, b) => b.length - a.length);
const sameWords = (words, at, phrase) => phrase.every((w, i) => words[at + i] === w);

/** A plain-letter name without generic words at its start or end; never empty (a name that is only a
 *  generic word is kept). The first letter is capitalised ("wojewodztwo mazowieckie" → "Mazowieckie"). */
export function stripGeneric(name) {
  return stripWords(name).text;
}

/** `stripGeneric` with `removed` = whether a generic word was dropped. */
function stripWords(name) {
  let words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  const before = words.length;
  for (let changed = true; changed; ) {
    changed = false;
    const lower = words.map((w) => w.toLowerCase());
    if (KEEP.has(lower.join(' '))) break;
    for (const phrase of PHRASES) {
      const n = phrase.length;
      if (words.length > n && sameWords(lower, 0, phrase)) {
        words = words.slice(n);
        while (words.length > 1 && dropsAsConnector(words[0])) words = words.slice(1);
        changed = true;
        break;
      }
      if (words.length > n && sameWords(lower, words.length - n, phrase)) {
        words = words.slice(0, -n);
        while (words.length > 1 && CONNECTORS.has(words.at(-1).toLowerCase())) words = words.slice(0, -1);
        changed = true;
        break;
      }
    }
    if (changed) continue;
    if (words.length > 2 && BEFORE_CONNECTOR.includes(lower[0]) && CONNECTORS.has(lower[1])) {
      words = words.slice(2);
      while (words.length > 1 && dropsAsConnector(words[0])) words = words.slice(1);
      changed = true;
    }
  }
  const text = words.join(' ').replace(/^[dy]'(?=\p{L})/u, '');
  return { text: capitalise(text), removed: words.length < before };
}

const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);

/** Direction words of English province names; a name of these only that ends in an adjective
 *  ("Southern", "North Western", "Central") keeps its generic word: "Southern Province". */
const DIRECTION_WORDS = new Set([
  'north', 'south', 'east', 'west', 'northern', 'southern', 'eastern', 'western', 'central',
  'northeastern', 'northwestern', 'southeastern', 'southwestern',
]);
const isDirectionAdjective = (words) => words.every((w) => DIRECTION_WORDS.has(w.toLowerCase()))
  && /(ern|central)$/i.test(words.at(-1));

/** The English name of the hover text from a plain-letter English label: without generic words, unless
 *  what is left is an adjective ("Silesian Voivodeship", "South Bohemian Region", "Jewish Autonomous
 *  Oblast" stay whole: "Silesian" alone is not a name) or only direction words ending in an adjective
 *  ("Southern Province", "North Western Province"). An adjective ends in -ish, or in -ian with at least
 *  7 letters (not the pinyin of "Fujian Province"). Null for no label. */
export function englishName(label) {
  if (!label) return null;
  const { text, removed } = stripWords(label);
  const words = text.split(/[\s-]+/).filter(Boolean);
  const last = words.at(-1) ?? '';
  const adjective = /ish$/i.test(last) || (/ian$/i.test(last) && last.length >= 7) || isDirectionAdjective(words);
  return removed && adjective ? capitalise(label.trim()) : text || null;
}

// Chinese and Korean suffixes for province, region and city, cut from the label before romanization
// (romanization writes Chinese and Korean as one word). Longest first.
const CJK_SUFFIXES = [
  '特别行政区', '特別行政區', '维吾尔自治区', '維吾爾自治區', '壮族自治区', '壯族自治區', '回族自治区', '回族自治區',
  '特别市', '特別市', '广域市', '廣域市', '自治区', '自治區', '省', '市', '县', '縣',
  '특별자치도', '특별자치시', '특별시', '광역시', '직할시', '도',
];

function stripCjk(label) {
  for (const s of CJK_SUFFIXES) {
    if (label.endsWith(s) && [...label].length - [...s].length >= 2) return label.slice(0, -s.length);
  }
  return label;
}

/** The first form of a label that gives several ("Trentino-Alto Adige/Südtirol", "Ханты-Мансийский
 *  автономный округ — Югра"): the part before a slash or a spaced dash. */
export function firstPart(label) {
  return label.split(/\s*\/\s*|\s+[–—-]\s+/)[0].trim() || label;
}

const sameLanguage = (a, b) => a === b || (a.startsWith('zh') && b.startsWith('zh'));

/** Label codes of state `qid`: `ctx.stateLanguages` (a checked override: the United States list Hawaiian
 *  and Spanish as official languages but not English) or the city pipeline's `languagesOf`. */
export function stateCodes(qid, ctx) {
  return aliased(ctx.stateLanguages?.[qid] ?? languagesOf(qid, ctx));
}

/** Label codes that Wikidata keeps for an older script form of a language: Moldovan "mo" labels are
 *  Cyrillic ("Кишинэу"); the language is Romanian ("ro": "Chisinau"). */
const CODE_ALIAS = { mo: 'ro' };
const aliased = (codes) => [...new Set(codes.map((c) => CODE_ALIAS[c] ?? c))];

/** Latin forms of a language that Wikidata keeps under their own label codes; tried before romanizing
 *  the main (Cyrillic) label (Serbian: the sr-el label, not a romanized Cyrillic one). */
const LATIN_LABELS = { sr: ['sr-el', 'sr-latn', 'sh'] };

/** Languages whose province names are adjectives before the generic word ("Moskovskaya oblast", "Lvivska
 *  oblast"): the adjective alone is not a name, so the full label is kept (the oblast and its capital
 *  city are different places). Suffixes of the last word, in plain letters. */
const ADJECTIVAL = {
  ru: ['skaya', 'skiy', 'skii', 'skoy', 'ckaya', 'ckiy'],
  uk: ['ska', 'skyi', 'zka'],
  be: ['skaya', 'skaja', 'ckaya', 'ski'],
  bg: ['ska', 'ski'],
  mk: ['ski', 'ska', 'cki'],
  sr: ['ski', 'cki', 'ska'],
};
/** Languages whose province names are genitives before the generic word ("Stockholms lan", "Vilniaus
 *  apskritis", "Perifereia Attikis"): the nominative is the region's usual name. Genitive endings,
 *  longest first. */
const GENITIVE = {
  sv: ['s'],
  fi: ['en', 'n'],
  lt: ['aus', 'ios', 'io', 'os', 'iu', 'es', 'o'],
  lv: ['es', 's'],
  el: ['ias', 'is', 'ou', 'as'],
  sq: ['es', 'it', 's'],
};

const endsWithAny = (text, suffixes) => suffixes.find((x) => text.toLowerCase().endsWith(x)) ?? null;

/** Whether `text` (a name after its generic words were dropped) is an adjective or a genitive in `code`. */
export function isOblique(text, code) {
  const list = ADJECTIVAL[code] ?? GENITIVE[code];
  return Boolean(list && endsWithAny(text.split(' ').at(-1), list));
}

/** Languages whose genitive is the nominative plus an ending, so the nominative is the name without it
 *  (Swedish: "Norrbottens lan" → "Norrbotten", "Vastra Gotalands lan" → "Vastra Gotaland"). */
const GENITIVE_ENDING = { sv: 's' };

/** The nominative of a genitive name in a GENITIVE_ENDING language (the ending of its last word
 *  dropped); else null. */
function nominativeBySuffix(text, code) {
  const ending = GENITIVE_ENDING[code];
  if (!ending || !text.toLowerCase().endsWith(ending) || text.length - ending.length < 3) return null;
  return text.slice(0, -ending.length);
}

/** The nominative of a one-word genitive region name from its capital city (P36): the capital's name in
 *  the same language when it starts with the name's stem ("Vilniaus" → "Vilnius", "Stockholms" →
 *  "Stockholm", "Elbasanit" → "Elbasan"); else null. */
function capitalNominative(entity, text, code, ctx) {
  const suffix = endsWithAny(text, GENITIVE[code] ?? []);
  if (!suffix || text.includes(' ')) return null;
  const stem = text.slice(0, -suffix.length).toLowerCase();
  if (stem.length < 3) return null;
  for (const qid of entity.claims?.P36 ?? []) {
    const capital = ctx.entities.get(qid);
    const label = capital && (labelIn(capital.labels ?? {}, code) ?? capital.labels?.mul);
    const name = label && acceptedName(firstPart(label), code);
    if (name && !name.includes(' ') && name.toLowerCase().startsWith(stem) && name.length - stem.length <= 3) return name;
  }
  return null;
}

/** The labels of `entity` in `code`: its Latin variants first (Serbian), then the label; a language
 *  without its own label uses Wikidata's "mul" (all languages) label. */
function labelsIn(entity, code) {
  const labels = entity.labels ?? {};
  return [...(LATIN_LABELS[code] ?? []).map((c) => labels[c]), labelIn(labels, code) ?? labels.mul].filter(Boolean);
}

/** Notes which rule gave the name of `entity`, when `ctx.stats` is an object (build log: rule → Set of QIDs). */
function tally(ctx, key, entity) {
  if (ctx.stats) (ctx.stats[key] ??= new Set()).add(entity.id, entity);
}

/**
 * The province's name in a language of state `stateQid` (spec goal 3), in plain letters and without
 * generic words; null when there is none (a curated name is needed).
 * - When the state's first language is in a script that does not romanize well (Arabic, Persian,
 *   Devanagari, Thai …; seen on the province's label in it, else on the state's own label), the name is
 *   null: no fallback to a minority language with a Latin label (Uzbek in Afghanistan, Kurdish in Iraq).
 * - Order of languages: the province's own official languages (its P37 only) that the state has
 *   (Wallonia: French; Catalonia: Catalan), then the languages of its native labels (P1705; Ticino:
 *   Italian), then the state's order. Per language: the Latin variant labels, the label (or "mul"),
 *   then the native labels; the first that is accepted gives the name.
 * - An adjective or genitive left after dropping the generic word (`isOblique`) is not used alone: a
 *   later label of the same language that is not one wins (a nominative native label); else, for a
 *   genitive, the capital city's name when the stems match ("Vilnius"); else, in Swedish, the name
 *   without its genitive -s ("Norrbotten"); else the full label with its generic word ("Moskovskaya oblast").
 */
export function localName(entity, stateQid, ctx) {
  if (!entity || !stateQid) return null;
  const native = (entity.claims?.P1705 ?? []).filter((v) => v && typeof v === 'object');
  const codes = stateCodes(stateQid, ctx);
  if (codes.length) {
    const first = codes[0];
    const sample = labelsIn(entity, first)[0] ?? ctx.entities.get(stateQid)?.labels?.[first];
    if (sample && !acceptedName(stripCjk(firstPart(sample)), first)) {
      tally(ctx, 'null: first language not accepted', entity);
      return null;
    }
  }
  const own = entity.claims?.P37?.length ? aliased(languagesOf(entity.id, ctx)) : [];
  const order = [
    ...own.filter((c) => codes.includes(c)),
    ...codes.filter((c) => native.some((v) => sameLanguage(v.language, c))),
    ...codes,
  ];
  for (const code of new Set(order)) {
    const candidates = [...labelsIn(entity, code), ...native.filter((v) => sameLanguage(v.language, code)).map((v) => v.text)];
    let oblique = null; // the first adjective or genitive form: { text, full }
    for (const label of candidates) {
      const plain = acceptedName(stripCjk(firstPart(label)), code);
      if (!plain) continue;
      const { text, removed } = stripWords(plain);
      if (removed && isOblique(text, code)) {
        oblique ??= { text, full: capitalise(plain) };
        continue;
      }
      tally(ctx, oblique ? 'oblique (a): nominative native label' : removed ? 'generic word dropped' : 'label as is', entity);
      return text;
    }
    if (oblique) {
      const capital = GENITIVE[code] ? capitalNominative(entity, oblique.text, code, ctx) : null;
      const plainGenitive = capital ? null : nominativeBySuffix(oblique.text, code);
      tally(ctx, capital ? 'oblique (b): capital city' : plainGenitive ? 'oblique (b2): genitive ending dropped' : 'oblique (c): full label', entity);
      return capital ?? plainGenitive ?? oblique.full;
    }
  }
  tally(ctx, 'null: no accepted label', entity);
  return null;
}

const covers = (n, year) => (n.from ?? -Infinity) <= year && year <= (n.to ?? Infinity);

/** The name of province `prov` (`{ qid }`) in `year`: the curated name, else `localName` for the state
 *  that holds its label point (`ctx.controlAt`), else for its country (P17) when no state with languages
 *  holds it. */
export function provinceName(prov, year, ctx) {
  const table = ctx.curated?.get(prov.qid)?.find((n) => covers(n, year));
  if (table) return table.name;
  const entity = ctx.entities.get(prov.qid);
  if (!entity) return null;
  let state = ctx.controlAt(prov, year);
  if (!state || !stateCodes(state, ctx).length) state = entity.claims?.P17?.[0] ?? null;
  return localName(entity, state, ctx);
}

/** The province's names as merged ranges `[{ from, to, name }]` from the first of `years` (ascending
 *  snapshot years) to an open end; computed at each snapshot year and where the curated table changes. */
export function provinceTimeline(prov, years, ctx) {
  const start = years[0];
  const marks = new Set(years);
  for (const n of ctx.curated?.get(prov.qid) ?? []) {
    if (n.from !== null && n.from > start) marks.add(n.from);
    if (n.to !== null && n.to + 1 > start) marks.add(n.to + 1);
  }
  const ranges = [];
  for (const year of [...marks].sort((a, b) => a - b)) {
    const name = provinceName(prov, year, ctx);
    const last = ranges.at(-1);
    if (last && last.name === name) continue;
    if (last) last.to = year - 1;
    ranges.push({ from: year, to: null, name });
  }
  return ranges;
}

/** Distance from p to the segment a–b, in degrees (planar). */
function segmentDistance(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** Douglas–Peucker simplification with tolerance `tol` degrees; the end points always stay. */
export function simplifyLine(coords, tol) {
  if (tol <= 0 || coords.length < 3) return coords;
  const keep = new Uint8Array(coords.length);
  keep[0] = keep[coords.length - 1] = 1;
  const stack = [[0, coords.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    let best = -1;
    let bestD = tol;
    for (let k = i + 1; k < j; k++) {
      const d = segmentDistance(coords[k], coords[i], coords[j]);
      if (d > bestD) [best, bestD] = [k, d];
    }
    if (best > 0) {
      keep[best] = 1;
      stack.push([i, best], [best, j]);
    }
  }
  return coords.filter((_, k) => keep[k]);
}

/**
 * Province boundary lines: only lines between two provinces of the same country (country borders come
 * from the border data), simplified with `tol` degrees and rounded to `digits` decimals. `groups` = Map key → `{ key, adm0, polygons }`
 * (polygons of the units, not merged: units of one province share its key, so the lines between them
 * are left out). One MultiLineString feature per country (`c` = its Natural Earth country code).
 */
export function provinceLines(groups, tol, digits = 4) {
  const k = 10 ** digits;
  const byCountry = new Map();
  for (const g of groups.values()) {
    if (!byCountry.has(g.adm0)) byCountry.set(g.adm0, []);
    byCountry.get(g.adm0).push({ type: 'Feature', properties: { name: g.key }, geometry: { type: 'MultiPolygon', coordinates: g.polygons } });
  }
  const features = [];
  for (const [adm0, list] of byCountry) {
    if (list.length < 2) continue;
    const parts = [];
    for (const line of borderLines(list)) {
      const coords = [];
      for (const [x, y] of simplifyLine(line.geometry.coordinates, tol)) {
        const p = [Math.round(x * k) / k, Math.round(y * k) / k];
        const last = coords.at(-1);
        if (!last || last[0] !== p[0] || last[1] !== p[1]) coords.push(p);
      }
      if (coords.length >= 2) parts.push(coords);
    }
    if (parts.length) features.push({ type: 'Feature', properties: { c: adm0 }, geometry: { type: 'MultiLineString', coordinates: parts } });
  }
  return { type: 'FeatureCollection', features };
}

/** Label point and area of a province from its polygons: the pole of inaccessibility of the largest
 *  polygon (`[lon, lat]`) and the area of all polygons, km². */
export function labelPoint(polygons) {
  let best = null;
  let bestArea = -1;
  let area = 0;
  for (const poly of polygons) {
    const a = polygonAreaKm2(poly);
    area += a;
    if (a > bestArea) [best, bestArea] = [poly, a];
  }
  if (!best) return null;
  const xs = best[0].map((c) => c[0]);
  const ys = best[0].map((c) => c[1]);
  const size = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const [x, y] = polylabel(best, Math.min(0.5, size / 20));
  return { lon: round(x), lat: round(y), area: Math.round(area) };
}
