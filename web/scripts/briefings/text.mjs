// Sentences: to compare a text with its source or with its older version.
import { createHash } from 'node:crypto';

/** The same text for the same words: no accents, plain quotation marks and hyphens, one space, small letters. */
export const flat = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[‘’`´]/g, "'").replace(/[“”«»]/g, '"')
  .replace(/[‐-―−]/g, '-').replace(/[\s*]+/g, ' ').toLowerCase().trim();

/** A point after an abbreviation or inside a name does not end a sentence. */
export const sentences = (text) => text.replace(/\b(St|Dr|Mr|Mrs|vs|No|Gen|Col|U\.S|al)\. /g, '$1.\u0001')
  .split(/\n|(?<=[.!?]["')]?)\s+(?=[A-Z0-9"'(])/).map((s) => s.replaceAll('\u0001', ' ').trim()).filter(Boolean);

/** The sentences that only one of two texts has, in the order of that text. A sentence that `cut` cut off is no change. */
export function sentenceDiff(before, after) {
  const [a, b] = [before, after].map((t) => sentences(t).filter((s) => !s.endsWith('[…]')));
  const [inA, inB] = [a, b].map((list) => new Set(list.map(flat)));
  return { gone: a.filter((s) => !inB.has(flat(s))), added: b.filter((s) => !inA.has(flat(s))) };
}

/** ref -> the flat text of that source: "3" and "l3" from the two dossiers, "p3" from programmes/<id>.json. */
export function sourceTexts(own, long, more = []) {
  const out = new Map();
  for (const [dossier, sign] of [[own, ''], [long, 'l']]) {
    const parts = dossier.split(sign ? /^#* ?SOURCE L(\d+)\b/m : /^#* ?SOURCE (\d+)\b/m);
    for (let i = 1; i < parts.length; i += 2) out.set(sign + parts[i], flat(parts[i + 1]));
  }
  more.forEach((s, i) => out.set(`p${i + 1}`, flat(`${s.title} ${s.date} ${s.text}`)));
  return out;
}
/** "a [...] b" -> the parts that must be in the source. */
export const quoteParts = (quote) => quote.split(/\[?(?:\.\.\.|…)\]?/);

const sourceParts = (dossier) => dossier.split(/^(?=## SOURCE )/m).slice(1).map((part) => {
  const [head, ...rest] = part.split('\n');
  // "## SOURCE L3: Insurgency in X (2019-present) (revision of 2026-12-21)" -> "Insurgency in X (2019-present)"
  return { head, title: head.replace(/^## SOURCE L?\d+: /, '').replace(/ \((revision of )?\d{4}(-\d\d){0,2}\)$/, ''), text: rest.join('\n').trim() };
});

/** The sites whose texts can stand in a public repository (CC BY-SA, CC BY). */
const FREE = /^https:\/\/(en\.wikipedia\.org|ourworldindata\.org|data\.worldbank\.org|ilostat\.ilo\.org|data-explorer\.oecd\.org)\//;
const HASHED = '[Not a free text: only a hash of each sentence]';
const hashOf = (sentence) => createHash('sha256').update(flat(sentence)).digest('hex').slice(0, 10);

/** The dossier as briefings-work/written/ keeps it: a text that is not free becomes a list of hashes. That is enough to see which
 *  sentences are new. `sources` = its list, in the order of the dossier. */
export function keptDossier(dossier, sources) {
  const [start, ...parts] = dossier.split(/^(?=## SOURCE )/m);
  if (parts.length !== sources.length) throw new Error(`the dossier has ${parts.length} sources, its list ${sources.length}`);
  return [start, ...parts.map((part, i) => {
    if (FREE.test(sources[i].url) || part.includes(HASHED)) return part;
    const [head, ...rest] = part.split('\n');
    return `${head}\n${HASHED}\n${sentences(rest.join('\n')).map(hashOf).join(' ')}\n\n`;
  })].join('');
}

/** sentenceDiff, also when the older text is a list of hashes: then nobody can say what is gone. */
function newsOf(before, after) {
  if (!before.includes(HASHED)) return sentenceDiff(before, after);
  const known = new Set(before.split(/\s+/));
  return { gone: [], added: sentences(after).filter((s) => !s.endsWith('[…]') && !known.has(hashOf(s))) };
}

/** title -> the whole text: one article can be two sources (its lead, and its sentences about AI). */
const byTitle = (parts) => parts.reduce((map, { title, text }) => map.set(title, `${map.get(title) ?? ''}\n${text}`), new Map());

/** The sources of a new dossier that are not in the old one or have other sentences: + is new, - is gone. */
export function dossierNews(before, after) {
  const parts = sourceParts(after);
  const [old, now] = [byTitle(sourceParts(before)), byTitle(parts)];
  const out = [];
  parts.forEach(({ head, title, text }, i) => {
    if (!old.has(title)) { out.push(`${head} [NEW SOURCE]\n${text}`); return; }
    const { added } = newsOf(old.get(title), text);
    // The list of events shows only the latest: older ones leave it at the start, that is no news.
    const first = parts.findIndex((p) => p.title === title) === i;
    const gone = first && !/^\d{4} in /.test(title) ? newsOf(old.get(title), now.get(title)).gone : [];
    if (added.length || gone.length) out.push([head, ...added.map((s) => `+ ${s}`), ...gone.map((s) => `- ${s}`)].join('\n'));
  });
  const lost = [...old.keys()].filter((t) => !now.has(t));
  if (lost.length) out.push(`## SOURCES THAT ARE NOT THERE ANY MORE\n${lost.map((t) => `- ${t}`).join('\n')}`);
  return out.join('\n\n');
}
