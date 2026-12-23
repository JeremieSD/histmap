// The rules of the page of an old state (public/briefings/states/<id>.json). checkState: the form (also a unit test over all files).
// checkStateSources: the quotes, years, numbers and names of a draft must be in its source texts.
import { checkTexts, yearsOf } from '../briefings/history/check.mjs';

export const PARTS = { began: [25, 65], height: [25, 65], ended: [25, 65], left: [15, 55] };
const SUMMARY = [20, 50];
export const FACTS = ['Capital', 'Main cities', 'Languages', 'Religion', 'Government', 'Founder'];
/** A fact starts with a capital, so its first word looks like a name. These are no names. */
const plainStart = (key, v) => (key === 'Government' || /^(Mainly|Mostly|Largely|Officially|Many|Several|Various|Both|Changed|Moving|None|No|Different|Separate|Local|Possibly|Probably|Perhaps|First|Later|Unknown|Traditional)\b/.test(v) ? String(v).replace(/^\w/, (c) => c.toLowerCase()) : v);
const words = (s) => s.trim().split(/\s+/).length;

/** @param {object} s a draft or a page
 *  @param {number[] | null} years the years in which the border data has the state
 *  @returns {string[]} the problems; none = good */
export function checkState(s, years = null) {
  const bad = [];
  const text = (v, where, [low, high]) => {
    if (typeof v !== 'string' || !v.trim()) { bad.push(`${where}: no text`); return; }
    if (words(v) < low || words(v) > high) bad.push(`${where}: ${words(v)} words, the limit is ${low} to ${high}`);
    if (/\b(the|no|other|these|our) sources?\b|\bsources? (say|give|differ|do|name|call)|\bthis (page|map|article)\b|dossier|border data|\b(the|on the) map (shows|gives|has)/i.test(v)) bad.push(`${where}: speaks about our sources or this page`);
    if (/\[\d+\]|\[…\]|https?:|\*\*|\bB\.?C\.?\b|\bA\.?D\.?\b/.test(v)) bad.push(`${where}: has a reference mark, a link, Markdown, or BC/AD (write BCE/CE)`);
  };
  if (!/^\d{4}-\d\d-\d\d$/.test(s.asOf ?? '')) bad.push('asOf: not a date');
  if (typeof s.when !== 'string' || !yearsOf(s.when)) bad.push(`when: "${s.when}" is not like 1299–1922, c. 550–330 BCE, 27 BCE–476 CE, 9th–13th centuries`);
  text(s.summary, 'summary', SUMMARY);
  for (const [part, limit] of Object.entries(PARTS)) text(s.parts?.[part], part, limit);
  const facts = Array.isArray(s.facts) ? s.facts : [];
  if (facts.length < 2 || facts.length > 5) bad.push(`facts: ${facts.length}, the limit is 2 to 5`);
  for (const [k, v] of facts) {
    if (!FACTS.includes(k)) bad.push(`facts: "${k}" is not one of ${FACTS.join(', ')}`);
    if (typeof v !== 'string' || !v.trim() || words(v) > 18) bad.push(`facts, ${k}: 1 to 18 words`);
  }
  if (new Set(facts.map(([k]) => k)).size !== facts.length) bad.push('facts: one of them is there twice');
  for (const side of ['before', 'after']) {
    const list = s[side];
    if (!Array.isArray(list) || list.length > 5) { bad.push(`${side}: a list of 0 to 5 names`); continue; }
    for (const x of list) { const name = Array.isArray(x) ? x[0] : x; if (typeof name !== 'string' || !name.trim() || words(name) > 9) bad.push(`${side}: "${name}" is not a short name`); }
  }
  const year = s.map?.year ?? s.map;
  if (year !== null && (!Number.isInteger(year) || (years && !years.includes(year)))) bad.push(`map: ${year} is not a year in which the border data has this state${years ? ` (${years.join(', ')})` : ''}`);
  return bad;
}

/** A draft against its sources (`texts`, in their order). `names`: words that can always stand in a text. */
export function checkStateSources(draft, texts, names = []) {
  const items = [
    { where: 'when', text: String(draft.when ?? ''), years: true },
    ...(draft.facts ?? []).map(([k, v]) => ({ where: `facts, ${k}`, text: `x ${plainStart(k, v)}` })),
    ...['before', 'after'].flatMap((side) => (draft[side] ?? []).map((n) => ({ where: side, text: `x ${n}` }))),
    ...[['summary', draft.summary], ...Object.keys(PARTS).map((p) => [p, draft.parts?.[p]])].map(([where, text]) => {
      const proof = draft.proof?.[where] ?? [];
      return { where, text: text ?? '', refs: [...new Set(proof.map((q) => q.ref))], proof };
    }),
  ];
  const bad = checkTexts(items.filter((i) => !(i.where === 'when' && /centur|s$|c\. /.test(i.text))), texts, names);
  for (const p of Object.keys(PARTS)) if (!draft.proof?.[p]?.length) bad.push(`${p}: no quote in "proof"`);
  return bad;
}
