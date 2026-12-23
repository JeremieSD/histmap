// The rules of the page of an armed group (public/briefings/groups/<id>.json). checkGroup: the form (also a unit test
// over all files). checkGroupSources: the quotes, numbers and names of a draft must be in the source texts.
import { isDate } from '../../../src/countries/model.js';
import { checkTexts } from '../history/check.mjs';

export const FACTS = ['Founded', 'Leader', 'Strength', 'Part of', 'Allies', 'Money'];
export const PARTS = ['How it began', 'What it wants', 'How it fights and gets money', 'Friends and enemies', 'Where it stands now'];
const words = (s) => s.trim().split(/\s+/).length;
const inOrder = (list, all) => list.every((x, i) => all.includes(x) && (!i || all.indexOf(list[i - 1]) < all.indexOf(x)));

/** `ids` = the groups with a page. @returns {string[]} the problems; none = a good page */
export function checkGroup(g, sourceCount, ids) {
  const bad = [];
  const need = (ok, text) => { if (!ok) bad.push(text); };
  const text = (v, where, min, max) => {
    if (typeof v !== 'string' || !v.trim()) { bad.push(`${where}: no text`); return; }
    if (words(v) < min || words(v) > max) bad.push(`${where}: ${words(v)} words, the limit is ${min} to ${max}`);
    if (/\b(the|no|other|these|our) sources?\b|\bsources? (say|give|differ|do|name|call)|\bthis page\b|dossier|Wikipedia|\[\d+\]|\[…\]|https?:|\*\*/i.test(v)) bad.push(`${where}: speaks about our sources or this page, or has a mark or a link`);
  };
  if (!Array.isArray(g.parts) || !Array.isArray(g.facts) || !Array.isArray(g.links)) return ['parts, facts and links are lists'];
  need(/^\d{4}-\d\d-\d\d$/.test(g.asOf ?? ''), 'asOf: not a date');
  text(g.kind, 'kind', 2, 9);
  text(g.summary, 'summary', 20, 55);
  need(g.facts.length >= 3 && inOrder(g.facts.map(([k]) => k), FACTS), `facts: 3 to 6 rows, in this order: ${FACTS.join(', ')}`);
  for (const [k, v] of g.facts) text(v, `fact ${k}`, 1, 16);
  need(g.parts.length >= 4 && inOrder(g.parts.map((p) => p.title), PARTS), `parts: 4 or 5, in this order: ${PARTS.join(', ')}`);
  for (const p of g.parts) {
    text(p.text, p.title, 40, 130);
    need(Array.isArray(p.refs) && p.refs.length && p.refs.every((r) => Number.isInteger(r) && r >= 1 && r <= sourceCount), `${p.title}: refs ${JSON.stringify(p.refs)}`);
  }
  need(g.links.length <= 6 && new Set(g.links.map((l) => l.group)).size === g.links.length, 'links: 6 at most, each group one time');
  for (const l of g.links) {
    need(ids.includes(l.group), `links: "${l.group}" is no group with a page`);
    text(l.how, `link ${l.group}`, 2, 12);
  }
  return bad;
}

/** One source from the web. */
export function checkMore(s) {
  const bad = [];
  for (const key of ['title', 'publisher', 'url', 'text']) if (typeof s[key] !== 'string' || !s[key].trim()) bad.push(`${key} is missing`);
  if (!/^https?:\/\/\S+$/.test(s.url ?? '')) bad.push('url is not a web address');
  if (/wikipedia\.org/.test(s.url ?? '')) bad.push('Wikipedia is not a source for "more"');
  if (s.date !== null && !isDate(s.date)) bad.push('date is YYYY, YYYY-MM, YYYY-MM-DD or null');
  return bad;
}

/** `texts` = the text of source 1, 2, ..., then of w1, w2, ...; `names` can always stand in a text. */
export function checkGroupSources(draft, texts, names) {
  return checkTexts([
    { where: 'summary', text: draft.summary ?? '' },
    ...(draft.facts ?? []).map(([k, v]) => ({ where: `fact ${k}`, text: `x ${v}` })),
    ...(draft.links ?? []).map((l) => ({ where: `link ${l.group}`, text: l.how ?? '' })),
    ...(draft.parts ?? []).map((p) => ({ where: p.title, text: p.text ?? '', refs: p.refs ?? [], proof: p.proof })),
  ], texts, names);
}
