// Era city names (spec 4.2): for a city and a year, the name that the controlling state used, in plain
// Latin letters, from the checked table, Pleiades, the Wikidata label in the state's language, or the
// modern local name from 1800; else no name.
import anyAscii from 'any-ascii';

/** Pleiades names are used up to this year (step 2). */
export const PLEIADES_UNTIL = 640;
/** Modern names are used from this year (step 4). */
export const MODERN_FROM = 1800;

// Pleiades languages whose names are ancient forms. Modern-language names (tr, ota, en, de, arb, …)
// often carry a period that starts far too early (Pleiades dates "İstanbul" from 1200 BC), so step 2
// leaves them out. '' = no language tag (mostly the main ancient name).
const ANCIENT_LANGS = new Set(['', 'la', 'grc', 'grc-Latn', 'akk', 'sux', 'hit', 'peo', 'elx', 'phn', 'cana', 'arc', 'hbo', 'egy', 'cop', 'syr', 'xur']);
// Scripts whose labels romanize well (checked on 20 sample names each, see README). Han only for Chinese.
const ACCEPTED_SCRIPTS = ['Latin', 'Greek', 'Cyrillic', 'Hangul'];
const CHINESE = new Set(['zh', 'zh-hans', 'zh-hant', 'zh-cn', 'zh-tw', 'zh-hk', 'zh-sg', 'zh-mo', 'zh-my', 'lzh', 'zh-classical']);
// Label codes asked for a Chinese language, in this order.
const CHINESE_LABELS = ['zh', 'zh-hans', 'zh-cn', 'zh-hant', 'zh-tw'];
const SCRIPT_RE = Object.fromEntries([...ACCEPTED_SCRIPTS, 'Han'].map((s) => [s, new RegExp(`^\\p{Script=${s}}$`, 'u')]));
const CJK = /[\p{Script=Han}\p{Script=Hangul}]/u;
const HANGUL = /\p{Script=Hangul}/u;

// Greek and Cyrillic changes before any-ascii, toward the usual (ELOT 743, BGN) forms.
const VOICELESS = /[θκξπστφχψΘΚΞΠΣΤΦΧΨ]/;
const GREEK_V = { α: 'a', ά: 'a', ε: 'e', έ: 'e', η: 'i', ή: 'i', Α: 'A', Ά: 'A', Ε: 'E', Έ: 'E', Η: 'I', Ή: 'I' };
const BEFORE_ASCII = [
  [/([οΟ])[υύΥΎ]/g, (_, o) => (o === 'ο' ? 'ou' : 'Ou')], // any-ascii gives "oy"
  [/([αάεέηήΑΆΕΈΗΉ])[υύΥΎ](.?)/g, (_, v, next) => `${GREEK_V[v]}${!next || VOICELESS.test(next) || !/\p{L}/u.test(next) ? 'f' : 'v'}${next}`],
  [/(^|[^\p{L}])Μπ/gu, '$1B'],
  [/(^|[^\p{L}])Γκ/gu, '$1G'],
  [/(^|[^\p{L}])Ντ/gu, '$1D'],
  [/[ьЬ]/g, ''], // soft sign: not written in plain forms (Tver, Yaroslavl)
  [/ъ/g, 'a'], // Bulgarian (Tarnovo)
  [/Ъ/g, 'A'],
];
// Ukrainian letters that any-ascii reads as Russian (national transliteration of 2010).
const UKRAINIAN = { г: 'h', Г: 'H', ґ: 'g', Ґ: 'G', и: 'y', И: 'Y', і: 'i', І: 'I' };
const UKRAINIAN_IOTATED = { є: ['ie', 'Ye'], ї: ['i', 'Yi'], й: ['i', 'Y'], ю: ['iu', 'Yu'], я: ['ia', 'Ya'] };

// Chinese characters whose place-name reading is not the one any-ascii gives.
const HAN_PLACE = { 长: 'chang', 長: 'chang', 都: 'du', 重: 'chong', 厦: 'xia', 廈: 'xia', 乐: 'le', 樂: 'le' };

// Korean Revised Romanization: initial consonants, vowels, and final consonants as [at the end of a
// syllable, before a vowel (carried over)], in Unicode jamo order.
const KO_INITIAL = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
const KO_VOWEL = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
const KO_FINAL = [
  ['', ''], ['k', 'g'], ['k', 'kk'], ['k', 'gs'], ['n', 'n'], ['n', 'nj'], ['n', 'n'], ['t', 'd'], ['l', 'r'],
  ['k', 'lg'], ['m', 'lm'], ['l', 'lb'], ['l', 'ls'], ['l', 'lt'], ['p', 'lp'], ['l', 'r'], ['m', 'm'], ['p', 'b'],
  ['p', 'bs'], ['t', 's'], ['t', 'ss'], ['ng', 'ng'], ['t', 'j'], ['t', 'ch'], ['k', 'k'], ['t', 't'], ['p', 'p'], ['t', ''],
];
const KO_NASAL = { k: 'ng', t: 'n', p: 'm' };

/** Revised Romanization of a word of Hangul syllables, with the common sound changes at syllable
 *  joins (carry-over before a vowel, nasalisation, ㄹ after a consonant). Other characters: any-ascii. */
function romanizeHangul(word) {
  const parts = [...word].map((ch) => {
    const k = ch.codePointAt(0) - 0xac00;
    if (k < 0 || k >= 11172) return { text: anyAscii(ch) };
    return { ini: Math.floor(k / 588), vow: Math.floor((k % 588) / 28), fin: k % 28 };
  });
  return parts
    .map((s, i) => {
      if (s.text !== undefined) return s.text;
      const prev = parts[i - 1];
      let ini = KO_INITIAL[s.ini];
      if (prev?.fin && s.ini === 11) ini = prev.fin === 21 ? '' : KO_FINAL[prev.fin][1];
      else if (prev?.fin !== undefined) {
        const end = KO_FINAL[prev.fin][0];
        if (s.ini === 5) ini = end === 'l' || end === 'n' ? 'l' : end ? 'n' : 'r';
        else if (s.ini === 2 && end === 'l') ini = 'l';
      }
      const next = parts[i + 1];
      let fin = KO_FINAL[s.fin][0];
      if (next?.ini === 11 && s.fin) fin = s.fin === 21 ? 'ng' : '';
      else if (next?.ini === 5 || next?.ini === 2 || next?.ini === 6) {
        if (fin === 'n' && next.ini === 5) fin = 'l';
        else if (KO_NASAL[fin]) fin = KO_NASAL[fin];
      }
      return ini + KO_VOWEL[s.vow] + fin;
    })
    .join('');
}

/** One word of Chinese (pinyin, place-name readings) or Korean, capitalised once. */
function romanizeCjk(word) {
  const text = HANGUL.test(word) ? romanizeHangul(word) : [...word].map((ch) => HAN_PLACE[ch] ?? anyAscii(ch)).join('');
  const lower = text.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** Plain Latin letters: any-ascii (Chinese and Korean as one capitalised word), then only ASCII letters,
 *  spaces, hyphens and apostrophes; a part in brackets is dropped. Empty string when nothing is left. */
export function plainLetters(s) {
  let text = String(s ?? '').replace(/\([^)]*\)/g, ' ');
  for (const [re, to] of BEFORE_ASCII) text = text.replace(re, to);
  const words = text.split(/\s+/).map((w) => (CJK.test(w) ? romanizeCjk(w) : anyAscii(w)));
  return words
    .join(' ')
    .replace(/[^A-Za-z '-]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s'-]+|[\s'-]+$/g, '');
}

/** Generic words around an English city label (Wikidata labels some cities by their municipality). */
const CITY_PREFIX = /^(?:(?:city|municipality|town|borough|commune|metropolitan city|canton) of )+/i;
const CITY_SUFFIX = /(?: (?:metropolitan |urban |city )?municipality| municipal district| district| province)$/i;

/**
 * English name of a city for the hover text (Plan H, spec goal 6): the English label of its Wikidata
 * `labels` (else the "mul" label) in plain letters, without a part after a comma or in brackets and without
 * generic words ("Municipality of Ljubljana" → "Ljubljana"); an English name that holds "City" keeps it
 * ("Mexico City"), and so does a generic phrase that one of `localNames` (the city's map names) holds
 * ("City of London"). Null when there is no label.
 */
export function cityEnglish(labels, localNames = []) {
  const label = labels?.en ?? labels?.mul;
  if (!label) return null;
  const plain = plainLetters(String(label).split(',')[0]);
  // A generic phrase that a local name holds too is part of the name ("City of London"): it stays.
  const local = localNames.filter(Boolean).map((n) => n.toLowerCase());
  const strip = (text, re) => {
    const m = re.exec(text);
    return m && !local.some((n) => n.includes(m[0].trim().toLowerCase())) ? text.replace(re, '') : text;
  };
  const text = strip(strip(plain, CITY_PREFIX), CITY_SUFFIX).trim();
  return text || null;
}

/** The script of all letters of `text` (one of the accepted scripts or Han), else null. */
function scriptOf(text) {
  const letters = text.match(/\p{L}/gu);
  if (!letters) return null;
  return Object.keys(SCRIPT_RE).find((s) => letters.every((l) => SCRIPT_RE[s].test(l))) ?? null;
}

/** Plain-letter form of a label in language `lang`, when its script romanizes well; else null.
 *  A Chinese or Korean label loses its suffix "city" (市; 시, 광역시, 특별시, 특별자치시). */
export function acceptedName(label, lang) {
  const script = scriptOf(label ?? '');
  if (!script) return null;
  let text = label;
  if (lang === 'uk') {
    // Iotated letters: a capital starts a word (Ye, Yi, Y, Yu, Ya); a small one is inside it (ie, i, iu, ia).
    text = text
      .replace(/[єїйюяЄЇЙЮЯ]/g, (ch) => {
        const lower = ch.toLowerCase();
        return UKRAINIAN_IOTATED[lower][lower === ch ? 0 : 1];
      })
      .replace(/[гГґҐиИіІ]/g, (ch) => UKRAINIAN[ch]);
  }
  if (script === 'Han') {
    if (!CHINESE.has(lang)) return null;
    if (text.length > 2) text = text.replace(/市$/, '');
  }
  if (script === 'Hangul') text = text.replace(/(.{2,}?)(특별자치시|특별시|광역시|시)$/u, '$1');
  return plainLetters(text) || null;
}

const CLASSICAL = new Set(['la', 'grc']);
// Labels in these languages are written in a form that is too modern before the given year: modern Greek
// (Romi, Konstantinoupoli) before the Greek state of 1830, Mongolian Cyrillic before 1941.
const LABEL_FROM = { el: 1830, mn: 1941 };
const languageCache = new WeakMap(); // ctx → Map qid → codes

/** Label codes of a state's official languages (P37), else of its languages used (P2936) (for a state
 *  item without either: those of `ctx.languageStates.get(qid)`), from the
 *  language items' Wikimedia code (P424) or ISO 639-1 code (P218). Latin and Ancient Greek go last when
 *  the state has a living language too (Kingdom of Hungary: Pozsony, not Posonium). */
export function languagesOf(qid, ctx) {
  if (!languageCache.has(ctx)) languageCache.set(ctx, new Map());
  const memo = languageCache.get(ctx);
  if (memo.has(qid)) return memo.get(qid);
  const own = ctx.entities.get(qid)?.claims ?? {};
  // A state item without languages (a dynasty item) uses its mapped language-bearing item.
  const mapped = ctx.languageStates?.get(qid);
  const claims = own.P37?.length || own.P2936?.length || !mapped ? own : (ctx.entities.get(mapped)?.claims ?? {});
  const langs = claims.P37?.length ? claims.P37 : (claims.P2936 ?? []);
  const codeOf = (l) => {
    const c = ctx.entities.get(l)?.claims;
    return c?.P424?.[0] ?? c?.P218?.[0];
  };
  const codes = [];
  for (const l of langs) {
    // A language without a code (Medieval Greek) takes the code of its parent language (Greek).
    let code = codeOf(l) ?? (ctx.entities.get(l)?.claims?.P279 ?? []).map(codeOf).find(Boolean);
    code = code?.replace(/-x-.*$/, ''); // private-use variant: its base language (la-x-medieval → la)
    if (code && !codes.includes(code)) codes.push(code);
  }
  codes.sort((a, b) => CLASSICAL.has(a) - CLASSICAL.has(b));
  memo.set(qid, codes);
  return codes;
}

/** The city's label for a language code (Chinese: the first of the usual Chinese label codes). */
export function labelIn(labels, code) {
  if (CHINESE.has(code)) return CHINESE_LABELS.map((c) => labels[c]).find(Boolean);
  return labels[code];
}

/** First accepted label of the city in the languages of state `qid` in `year`, else null. */
function stateName(cityEntity, qid, year, ctx) {
  if (!cityEntity || !qid) return null;
  for (const code of languagesOf(qid, ctx)) {
    if (year < (LABEL_FROM[code] ?? -Infinity)) continue;
    const name = acceptedName(labelIn(cityEntity.labels ?? {}, code), code);
    if (name) return name;
  }
  return null;
}

const covers = (n, year) => (n.from ?? -Infinity) <= year && year <= (n.to ?? Infinity);

/** A Pleiades name whose attested period ends in or after this year is a modern form (Tel Aviv, al-Uqsur). */
const PLEIADES_MODERN = 1500;
// Pleiades abbreviates colonia ("Col. Barcino"): written out, or left out when the place has a Latin form.
const COLONIA = /^Col /;
const formsCache = new WeakMap(); // ctx → Map city qid → forms

/** The first year of the checked timeline of `city`, else null. */
function firstChecked(city, ctx) {
  const names = ctx.curated?.get(city.qid);
  return names?.length ? Math.min(...names.map((n) => n.from ?? -Infinity)) : null;
}

/**
 * The Pleiades names of `place` that step 2 may use, in plain letters: `[{ name, lang, from, to, span }]`
 * (`lang` cut to 3 letters, `span` = length of the attested period). Only names in an ancient language,
 * with a vowel and with an attested period that ends before 1500; an untagged name only when it is the
 * place title (or one part of an "A/B" title); "Col X" becomes "Colonia X" (`colonia` true). A name
 * applies from the later of its period start and `start` (the city's Wikidata start year: not before the
 * city was founded); an untagged name also not before `checkedFrom` (the first year of the city's checked
 * timeline). A name left with no years is dropped.
 */
export function pleiadesForms(place, { start = null, checkedFrom = null } = {}) {
  const titles = new Set(place.title.split('/').map((t) => plainLetters(t).toLowerCase()));
  const forms = [];
  for (const n of place.names) {
    if (!ANCIENT_LANGS.has(n.lang) || n.from === null || n.to === null || n.to >= PLEIADES_MODERN) continue;
    const plain = plainLetters(n.name);
    if (!/[aeiou]/i.test(plain)) continue;
    if (n.lang === '' && !titles.has(plain.toLowerCase())) continue;
    const from = Math.max(n.from, start ?? -Infinity, n.lang === '' ? (checkedFrom ?? -Infinity) : -Infinity);
    if (from > n.to) continue;
    const colonia = COLONIA.test(plain);
    const name = colonia ? plain.replace(COLONIA, 'Colonia ') : plain;
    forms.push({ name, lang: n.lang.slice(0, 3), from, to: n.to, span: n.to - n.from, colonia, titled: titles.has(plain.toLowerCase()) });
  }
  return forms;
}

/** `pleiadesForms` of the city's Pleiades place, with its start year and first checked year (cached per ctx). */
function formsOf(city, ctx) {
  const place = city.pleiades ? ctx.pleiades.get(city.pleiades) : null;
  if (!place) return [];
  if (!formsCache.has(ctx)) formsCache.set(ctx, new Map());
  const memo = formsCache.get(ctx);
  if (!memo.has(city.qid)) memo.set(city.qid, pleiadesForms(place, { start: city.start ?? null, checkedFrom: firstChecked(city, ctx) }));
  return memo.get(city.qid);
}

/** Step 2: the Pleiades ancient name (`pleiadesForms`) of the period that holds `year`. A "Colonia" form
 *  gives way to another Latin form of the year. Among several: the form in a language of the controlling
 *  state (Latin or Greek, in the state's order), else the form of the Pleiades title, else a Latin, then
 *  Greek, then untagged form, else the first one Pleiades lists. Inside one language the form of the
 *  title wins, else the one with the longest attested period. */
function pleiadesName(city, year, polity, ctx) {
  let names = formsOf(city, ctx).filter((n) => covers(n, year));
  if (names.some((n) => n.lang === 'la' && !n.colonia)) names = names.filter((n) => !n.colonia);
  if (!names.length) return null;
  const langs = polity ? languagesOf(polity, ctx).map((c) => (c === 'el' ? 'grc' : c)) : [];
  // Among several forms of one group: the form of the title, else the longest attested one.
  const best = (group) => group.find((n) => n.titled) ?? group.reduce((a, n) => (n.span > a.span ? n : a), group[0]);
  const inLang = (l) => names.filter((n) => n.lang === l);
  for (const l of langs) if (inLang(l).length) return best(inLang(l)).name;
  const titled = names.find((n) => n.titled);
  if (titled) return titled.name;
  for (const l of ['la', 'grc', '']) if (inLang(l).length) return best(inLang(l)).name;
  return names[0].name;
}

/**
 * True when a checked city near `city` (`ctx.twins`: Map qid → checked QIDs within 10 km) has a name for
 * `year` and the city's own checked timeline does not cover it: the place then has the checked city's
 * name, and the city no label (one name per place; cleanup ruling).
 */
export function shadowed(city, year, ctx) {
  if (ctx.curated?.get(city.qid)?.some((n) => covers(n, year))) return false;
  return (ctx.twins?.get(city.qid) ?? []).some((q) => ctx.curated?.get(q)?.some((n) => n.name !== null && covers(n, year)));
}

/**
 * The name of `city` in `year` and the step of spec 4.2 that gave it: `{ name, step }`, step 1 (checked
 * table), 2 (Pleiades, year ≤ 640), 3 (label in the language of the controlling state, year > 640 and
 * not before the city's Wikidata start year `city.start`), 4 (modern local
 * name, year ≥ 1800) or 5 (no name: `name` null; also in the years a checked city nearby names the
 * place, `shadowed`).
 * `ctx` = { curated: Map qid → [{ from, to, name }], pleiades: Map id → place, entities: Map qid → Entity,
 * controlAt(city, year) → state QID | null, languageStates?: Map state QID → language-bearing QID,
 * twins?: Map qid → checked QIDs nearby }.
 */
export function resolveName(city, year, ctx) {
  const table = ctx.curated?.get(city.qid)?.find((n) => covers(n, year));
  if (table) return { name: table.name, step: 1 };
  if (shadowed(city, year, ctx)) return { name: null, step: 5 };
  const polity = ctx.controlAt(city, year);
  if (year <= PLEIADES_UNTIL) {
    const name = pleiadesName(city, year, polity, ctx);
    if (name) return { name, step: 2 };
  }
  const entity = ctx.entities.get(city.qid);
  // Step 3 only after antiquity (there: checked table and Pleiades only) and from the city's own
  // Wikidata start year (`start`; `from` may be an earlier Pleiades year).
  if (year > PLEIADES_UNTIL && year >= (city.start ?? -Infinity)) {
    const controlled = stateName(entity, polity, year, ctx);
    if (controlled) return { name: controlled, step: 3 };
  }
  if (year >= MODERN_FROM && entity) {
    const modern = stateName(entity, entity.claims?.P17?.[0], year, ctx) ?? (plainLetters(entity.labels?.en) || null);
    if (modern) return { name: modern, step: 4 };
  }
  return { name: null, step: 5 };
}

/** The name of `city` in `year` (spec 4.2), or null when the city has no label then. */
export function nameFor(city, year, ctx) {
  return resolveName(city, year, ctx).name;
}

/**
 * The city's names as merged ranges `[{ from, to, name }]` (`to` null = open end), only over the years
 * the city exists: from its `from` (`from: null` when unknown) to its `to`; a checked timeline that
 * starts earlier or ends later extends them. Names are computed at the snapshot `years` and also at every year
 * where the checked table (the city's or a nearby checked city's, `shadowed`), a Pleiades name or a step
 * limit changes, so a rename falls in its exact year.
 */
export function timeline(city, years, ctx) {
  const curated = ctx.curated?.get(city.qid) ?? [];
  const starts = [city.from, ...curated.map((n) => n.from)].filter((y) => y !== null && y !== undefined);
  const start = starts.length ? Math.min(...starts) : -Infinity;
  // A checked timeline that runs past the city's Wikidata end extends it too (`to: null` = open).
  const end = Math.max(city.to ?? Infinity, ...curated.map((n) => n.to ?? Infinity));
  const marks = [...years, PLEIADES_UNTIL + 1, MODERN_FROM];
  const twins = (ctx.twins?.get(city.qid) ?? []).flatMap((q) => ctx.curated?.get(q) ?? []);
  for (const n of [...curated, ...twins, ...formsOf(city, ctx)]) {
    if (n.from !== null && n.from !== undefined) marks.push(n.from);
    if (n.to !== null && n.to !== undefined) marks.push(n.to + 1);
  }
  const points = [...new Set([start, ...marks.filter((y) => y > start && y <= end)])].sort((a, b) => a - b);
  // An unknown start year: the first range is open (`from: null`), its name is that of the first mark.
  const ranges = [];
  for (const year of points) {
    const name = nameFor(city, year === -Infinity ? points[1] ?? years[0] : year, ctx);
    const last = ranges.at(-1);
    if (last && last.name === name) continue;
    if (last) last.to = year - 1;
    ranges.push({ from: year === -Infinity ? null : year, to: null, name });
  }
  ranges.at(-1).to = end === Infinity ? null : end;
  return ranges;
}

/** Whether point (x, y) is inside a ring (even-odd rule). */
function inRing(ring, x, y) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Distance in km from (x, y) to the segment a–b (equirectangular, good for short distances). */
function segmentKm([ax, ay], [bx, by], x, y) {
  const kx = 111.32 * Math.cos((y * Math.PI) / 180);
  const ky = 110.57;
  const [px, py, qx, qy] = [(ax - x) * kx, (ay - y) * ky, (bx - x) * kx, (by - y) * ky];
  const dx = qx - px;
  const dy = qy - py;
  const t = dx || dy ? Math.max(0, Math.min(1, -(px * dx + py * dy) / (dx * dx + dy * dy))) : 0;
  return Math.hypot(px + t * dx, py + t * dy);
}

/**
 * The state that holds each city in one border snapshot: for each of `cities`, the QID of the `area`
 * feature that contains it, or null for a city in no area or in an area without a QID (sea, unclaimed
 * land). The border areas are cut at a coarse coast and lake line, so a port just outside every area
 * takes the nearest area within `coastKm` (default 15 km). The QID is `hbQids[name]` when the name table has the
 * area's name (historical-basemaps units; it also wins over a Cliopatria `qid`, as Cliopatria links some
 * polities to a wrong item, e.g. Byzantine Empire → Q112039853 "Foreign relations of the Byzantine
 * Empire"), else the area's `qid`.
 */
export function controllersIn(features, cities, hbQids = {}, coastKm = 15) {
  const areas = [];
  for (const f of features) {
    if (f.properties?.k !== 'area') continue;
    const qid = (Object.hasOwn(hbQids, f.properties.name ?? '') ? hbQids[f.properties.name] : f.properties.qid) ?? null;
    const g = f.geometry;
    const polys = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
    for (const rings of polys) {
      const box = [Infinity, Infinity, -Infinity, -Infinity];
      for (const [x, y] of rings[0]) {
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], y);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], y);
      }
      areas.push({ qid, box, rings });
    }
  }
  const margin = coastKm / 110; // degrees of latitude; longitude is widened by 1 / cos(lat) below
  return cities.map(({ lon, lat }) => {
    const mx = margin / Math.max(0.1, Math.cos((lat * Math.PI) / 180));
    const near = areas.filter((a) => lon >= a.box[0] - mx && lon <= a.box[2] + mx && lat >= a.box[1] - margin && lat <= a.box[3] + margin);
    const inside = near.find(
      (a) => inRing(a.rings[0], lon, lat) && !a.rings.slice(1).some((h) => inRing(h, lon, lat)),
    );
    if (inside) return inside.qid;
    let best = null;
    for (const a of near) {
      for (const ring of a.rings) {
        for (let i = 0; i + 1 < ring.length; i++) {
          const d = segmentKm(ring[i], ring[i + 1], lon, lat);
          if (d <= coastKm && (!best || d < best.d)) best = { d, qid: a.qid };
        }
      }
    }
    return best?.qid ?? null;
  });
}

/** `controlAt(city, year)` from per-snapshot controllers: `table` = Map city id → [QID | null] in the
 *  order of the ascending snapshot `years`; the latest snapshot at or before `year` counts. */
export function controlLookup(years, table) {
  return (city, year) => {
    let lo = 0;
    let hi = years.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (years[mid] <= year) {
        found = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return found < 0 ? null : (table.get(city.id)?.[found] ?? null);
  };
}
