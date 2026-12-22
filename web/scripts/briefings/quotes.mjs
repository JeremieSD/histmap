// The proof of the armed parts: npm run briefings:quotes [-- id id ...]
// Statements about armed groups, states and parties do harm when they are wrong. So each sentence, aim, place and
// strength in `armed` of a draft needs the exact words of a source, in briefings-work/verify/<id>.json (PROVING.md).
// This script looks for a statement with no quote, and for a quote that is not in the source that it names.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const work = fileURLToPath(new URL('../../briefings-work/', import.meta.url));
const programmes = fileURLToPath(new URL('programmes/', import.meta.url));
const read = (file) => readFileSync(file, 'utf8');

/** The same text for the same words: no accents, plain quotation marks and hyphens, one space, small letters. */
const flat = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').replace(/[‘’`´]/g, "'").replace(/[“”«»]/g, '"')
  .replace(/[‐-―−]/g, '-').replace(/[\s*]+/g, ' ').toLowerCase().trim();
/** A point after an abbreviation or inside a name does not end a sentence. */
const sentences = (text) => text.replace(/\b(St|Dr|Mr|Mrs|vs|No|Gen|Col|U\.S|al)\. /g, '$1.\u0001')
  .split(/(?<=[.!?]["')]?)\s+(?=[A-Z0-9"'(])/).map((s) => s.replaceAll('\u0001', ' ').trim()).filter(Boolean);

/** ref -> the text of that source, for the two dossiers and the programmes of a country. */
function sourceTexts(id) {
  const out = new Map();
  for (const [file, sign] of [['dossiers', ''], ['dossiers-long', 'l']]) {
    const parts = read(`${work}${file}/${id}.md`).split(sign ? /^#* ?SOURCE L(\d+)\b/m : /^#* ?SOURCE (\d+)\b/m);
    for (let i = 1; i < parts.length; i += 2) out.set(sign + parts[i], flat(parts[i + 1]));
  }
  const more = `${programmes}${id}.json`;
  if (existsSync(more)) JSON.parse(read(more)).forEach((s, i) => out.set(`p${i + 1}`, flat(`${s.title} ${s.date} ${s.text}`)));
  return out;
}

/** What is not proved in one country. */
function openPoints(id) {
  const file = `${work}verify/${id}.json`;
  if (!existsSync(file)) return ['there is no proof file'];
  const { armed } = JSON.parse(read(`${work}drafts/${id}.json`));
  const proofs = JSON.parse(read(file));
  const sources = sourceTexts(id);
  const items = new Map([['armed text', { refs: armed.refs, statements: sentences(armed.text) }]]);
  for (const g of armed.groups) items.set(g.name, { refs: g.refs, statements: [g.area, g.strength, ...g.aims, ...sentences(g.now)].filter(Boolean) });
  const bad = [];
  for (const [where, { statements }] of items) {
    const claims = proofs.filter((p) => p.where === where && p.claim).map((p) => flat(p.claim));
    for (const s of statements.map(flat)) if (!claims.some((c) => s.includes(c) || c.includes(s))) bad.push(`${where}: no proof for "${s.slice(0, 110)}"`);
  }
  for (const { where, claim, ref, quote, why } of proofs) {
    const item = items.get(where);
    if (!item) bad.push(`"${where}" is no group on the page`);
    else if (!quote) {
      if (!why) bad.push(`${where}: "${claim}" has no quote and no "why"`);
    } else if (!item.refs.map(String).includes(String(ref))) bad.push(`${where}: ${ref} is not in the refs of the item`);
    else {
      const text = sources.get(String(ref)) ?? '';
      for (const q of quote.split(/\[?(?:\.\.\.|…)\]?/)) if (!text.includes(flat(q))) bad.push(`${where}: not in ${ref}: "${q.trim().slice(0, 120)}"`);
    }
  }
  return bad;
}

const args = process.argv.slice(2);
const ids = args.length ? args : readdirSync(`${work}drafts`).map((f) => f.replace(/\.json$/, ''));
let problems = 0;
for (const id of ids) {
  const bad = openPoints(id);
  problems += bad.length;
  console.log(bad.length ? `${id}:\n${bad.map((b) => `  - ${b}`).join('\n')}` : `${id}: proved`);
}
console.log(`${problems} open points in ${ids.length} countries`);
if (problems) process.exitCode = 1;
