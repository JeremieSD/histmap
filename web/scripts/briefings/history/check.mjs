// The rules of a history (public/briefings/history/<id>.json). checkHistory: the form (also a unit test over all files).
// checkAgainstSources: the quotes, years, numbers and names of a draft must be in the source texts of the writer.
import { flat, quoteParts } from '../text.mjs';

export const LIMITS = { points: [5, 8], lead: [20, 60], title: [1, 9], text: [20, 65] };
const words = (s) => s.trim().split(/\s+/).length;
const between = (n, [low, high]) => n >= low && n <= high;

const CENTURY = String.raw`(\d{1,2})(?:st|nd|rd|th)`;
const AGE = String.raw`(?:(early|mid|late)[- ])?`;
const span = (part, first, last) => { const third = Math.round((last - first) / 3); return part === 'early' ? [first, first + third] : part === 'mid' ? [first + third, last - third] : part === 'late' ? [last - third, last] : [first, last]; };
/** "1772–1795", "c. 900", "221 BCE", "1950s", "16th century", "5th–8th centuries" -> [first, last] in years with 0 = 1 BCE; else null. */
export function yearsOf(when) {
  const t = when.replace(/[‐-―]/g, '-').trim();
  const bce = / BCE$/.test(t);
  const rest = t.replace(/ B?CE$/, '').replace(/^c\. /, '').replace(/(\d),(?=\d{3}\b)/g, '$1');
  let m;
  if ((m = new RegExp(`^${AGE}(\\d{3,4})s$`).exec(rest))) {
    const [first, length] = [Number(m[2]), m[2].endsWith('00') && !/^\d+[1-9]0$/.test(m[2]) ? 100 : 10];
    return bce ? null : span(m[1], first, first + length - 1);
  }
  if ((m = new RegExp(`^${AGE}${CENTURY}(?:(?:-| to (?:the )?)${CENTURY})? centur(?:y|ies)$`).exec(rest))) {
    const list = [Number(m[2]), Number(m[3] ?? m[2])];
    if (list.some((c) => c < 1 || c > 40)) return null;
    const [a, b] = bce ? [1 - list[0] * 100, -(list[1] - 1) * 100] : [(list[0] - 1) * 100 + 1, list[1] * 100];
    return a <= b ? span(m[1], a, b) : null;
  }
  if ((m = /^(\d{1,5})(?: (BCE|CE))?(?:-(?:c\. )?(\d{1,5}|today))?$/.exec(rest))) {
    const now = new Date().getUTCFullYear();
    let end = m[3] === 'today' ? now : Number(m[3] ?? m[1]);
    // "1939-45"
    if (m[3] && m[3].length < m[1].length && !bce && !m[2]) end = Number(m[1].slice(0, m[1].length - m[3].length) + m[3]);
    const a = bce || m[2] === 'BCE' ? 1 - Number(m[1]) : Number(m[1]);
    const b = bce ? 1 - (m[3] ? Number(m[3]) : Number(m[1])) : m[2] === 'BCE' && !m[3] ? a : end;
    return a <= b && b <= now ? [a, b] : null;
  }
  return null;
}

/** How long after an event a map can show it: the old border data has few years. */
const lateness = (year) => (year < 1000 ? 120 : year < 1500 ? 80 : year < 1800 ? 40 : 20);

/** @returns {string[]} the problems; none = a good history */
export function checkHistory(h, sourceCount = h.sources?.length ?? 0, snapshots = null) {
  const bad = [];
  const text = (v, where, limit) => {
    if (typeof v !== 'string' || !v.trim()) { bad.push(`${where}: no text`); return; }
    if (!between(words(v), limit)) bad.push(`${where}: ${words(v)} words, the limit is ${limit.join(' to ')}`);
    if (/\b(the|no|other|these|our) sources?\b|\bsources? (say|give|differ|do|name|call)|\bthis (page|map|history|timeline)\b|dossier|\b(the|on the) map (shows|gives|has)|\bshown on the map/i.test(v)) bad.push(`${where}: speaks about our sources or this page`);
    if (/\[\d+\]|\[…\]|https?:|\*\*|\bB\.?C\.?\b|\bA\.?D\.?\b/.test(v)) bad.push(`${where}: has a reference mark, a link, Markdown, or BC/AD (write BCE/CE)`);
  };
  if (!Array.isArray(h.points)) return ['points: not a list'];
  if (!/^\d{4}-\d\d-\d\d$/.test(h.asOf ?? '')) bad.push('asOf: not a date');
  text(h.lead, 'lead', LIMITS.lead);
  if (!between(h.points.length, LIMITS.points)) bad.push(`points: ${h.points.length}, the limit is ${LIMITS.points.join(' to ')}`);
  let before = -Infinity;
  h.points.forEach((p, i) => {
    const where = `point ${i + 1} (${p.when})`;
    text(p.title, `${where}, title`, LIMITS.title);
    text(p.text, `${where}, text`, LIMITS.text);
    if (/[.:]$/.test(p.title ?? '')) bad.push(`${where}: a title has no point or colon at its end`);
    if (!Array.isArray(p.refs) || !p.refs.length || p.refs.some((r) => !Number.isInteger(r) || r < 1 || r > sourceCount)) bad.push(`${where}: refs ${JSON.stringify(p.refs)}`);
    const years = typeof p.when === 'string' ? yearsOf(p.when) : null;
    if (!years) { bad.push(`${where}: "when" is like 1795, 1772–1795, c. 900, 221 BCE, 1950s, 16th century, 2014–today`); return; }
    if (years[0] < before) bad.push(`${where}: not in the order of time`);
    before = years[0];
    const map = p.map?.year ?? p.map;
    if (map === null || map === undefined) return;
    if (!Number.isInteger(map) || (snapshots && !snapshots.includes(map))) bad.push(`${where}: map ${map} is not a year of the border data`);
    else if (map < years[0]) bad.push(`${where}: map ${map} is before the event`);
    else if (map > years[1] + lateness(years[1])) bad.push(`${where}: map ${map} is too long after the event`);
  });
  const maps = h.points.map((p) => p.map?.year ?? p.map).filter((m) => m !== null && m !== undefined);
  if (new Set(maps).size !== maps.length) bad.push('map: two points have the same year');
  return bad;
}

const simple = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’‘ʻʼ`]/g, "'").replace(/[‐‑–—−]/g, '-').toLowerCase();
const digits = (s) => s.replace(/(\d)[,\u00a0 ](?=\d{3}\b)/g, '$1');
const NUMBER = /\d+(?:\.\d+)?/g;
/** Words with a capital letter that no source must have: the start of a sentence is not tested. */
const COMMON = new Set(['BCE', 'CE', 'I', 'European', 'Europeans', 'Europe', 'Africa', 'African', 'Africans', 'Asia', 'Asian', 'Christian', 'Christians', 'Christianity', 'Muslim', 'Muslims', 'Islam', 'Islamic', 'Jewish', 'Jews', 'Catholic', 'Catholics', 'Protestant', 'Protestants', 'Orthodox', 'Communist', 'Communists', 'Nazi', 'Nazis', 'Cold', 'War', 'World', 'First', 'Second', 'Soviet', 'Union', 'United', 'States', 'Nations', 'UN', 'EU', 'NATO', 'US', 'UK', 'Britain', 'British', 'Western', 'Eastern', 'Northern', 'Southern', 'West', 'East', 'North', 'South', 'Middle', 'Ages', 'American', 'Americans', 'America', 'Indigenous', 'Black', 'Great', 'Buddhist', 'Buddhism', 'Hindu', 'Hindus', 'Hinduism', 'Sunni', 'Shia', 'Latin', 'Americas', 'Atlantic', 'Pacific', 'Roman', 'Romans', 'Rome', 'Greek', 'Arab', 'Arabs', 'Arabic', 'French', 'France', 'German', 'Germany', 'Germans', 'Spanish', 'Spain', 'Dutch', 'Portuguese', 'Portugal', 'Italian', 'Italy', 'Russian', 'Russia', 'Japanese', 'Japan', 'Chinese', 'China', 'Parliament', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']);

/** Pieces of a draft [{ where, text, refs?, proof?, years? }] against `texts` (source 1, 2, ...): each number and name must be
 *  in the sources, and each ref needs a quote that is in its source. `names` can always stand in a text.
 *  `years`: the text is a date, so its numbers must be there as they are. */
export function checkTexts(items, texts, names = []) {
  const bad = [];
  const all = texts.join('\n');
  const source = simple(all);
  const flatTexts = texts.map(flat);
  const known = new Set(digits(all).match(NUMBER) ?? []);
  const values = [...known].map(Number);
  const near = (n) => values.some((v) => [1, 1e3, 1e6].some((unit) => v && Math.abs(n * unit - v) <= Math.abs(v) * 0.03));
  const own = new Set(names.flatMap((n) => simple(n).split(/[^\p{L}]+/u)));
  for (const { where, text: t, refs, proof, years } of items) {
    for (const n of digits(t).match(NUMBER) ?? []) {
      // A year must be there as it is; another number can be rounded.
      const good = known.has(n) || Number(n) <= 12 || (!years && !/^1\d{3}$|^20\d\d$/.test(n) && near(Number(n)));
      if (!good) bad.push(`${where}: ${n} is not in the sources`);
    }
    for (const sentence of t.split(/(?<=[.!?:;]["')]?)\s+/)) {
      for (const [w] of [...sentence.matchAll(/\p{Lu}[\p{L}\p{M}'’ʻ-]+/gu)].slice(/^["'(]?\p{Lu}/u.test(sentence) ? 1 : 0)) {
        const name = w.replace(/['’]s?$/, '');
        const stem = simple(name).replace(/(ians?|ans?|ese|ish|s)$/, '');
        if (!COMMON.has(name) && !own.has(simple(name)) && !source.includes(simple(name)) && !(stem.length > 3 && source.includes(stem))) bad.push(`${where}: "${name}" is not in the sources`);
      }
    }
    if (!refs) continue;
    const quotes = Array.isArray(proof) ? proof : [];
    for (const r of refs) if (!quotes.some((q) => q.ref === r)) bad.push(`${where}: source ${r} has no quote in "proof"`);
    for (const { ref, quote } of quotes) {
      if (!refs.includes(ref)) bad.push(`${where}: a quote from source ${ref}, which is not in refs`);
      const parts = quoteParts(quote ?? '').map(flat).filter(Boolean);
      if (!parts.length || parts.some((x) => !(flatTexts[ref - 1] ?? '').includes(x))) bad.push(`${where}: this quote is not in source ${ref}: "${String(quote).slice(0, 90)}"`);
    }
  }
  return bad;
}

/** A history against its sources; `countryName` can always stand in a text. */
export function checkAgainstSources(draft, texts, countryName = '') {
  const items = [{ where: 'lead', text: draft.lead ?? '' }];
  (draft.points ?? []).forEach((p, i) => {
    const where = `point ${i + 1} (${p.when})`;
    items.push({ where: `${where}, title`, text: `x ${p.title ?? ''}` }, { where, text: p.text ?? '', refs: p.refs ?? [], proof: p.proof });
    if (!/century|centuries|s$|c\. /.test(p.when ?? '')) items.push({ where: `${where}, when`, text: String(p.when).replace('today', ''), years: true });
  });
  return checkTexts(items, texts, [countryName]);
}
