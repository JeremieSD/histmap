// Drafts -> pages of the armed groups: node scripts/briefings/groups/finish.mjs [--check] [id id ...]
// Reads briefings-work/groups/drafts/<id>.json, checks it against its dossier and its own web sources, and writes
// public/briefings/groups/<id>.json and the list groups/index.json. A draft with a problem is not written; `--check` writes nothing. The proofs stay in
// the drafts.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sourceTexts } from '../text.mjs';
import { checkGroup, checkGroupSources, checkMore } from './check.mjs';
import { GROUP_LIST } from './list.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const work = `${root}briefings-work/groups/`;
const out = `${root}public/briefings/groups/`;
mkdirSync(out, { recursive: true });
const args = process.argv.slice(2);
const onlyCheck = args.includes('--check');
const ids = args.filter((a) => !a.startsWith('--'));
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

let problems = 0;
for (const { id, name, short, on } of GROUP_LIST.filter((g) => (ids.length ? ids.includes(g.id) : existsSync(`${work}drafts/${g.id}.json`)))) {
  let bad;
  try {
    const own = readJson(`${work}dossiers/${id}.sources.json`);
    const dossier = readFileSync(`${work}dossiers/${id}.md`, 'utf8').split(/^## OUR COUNTRY PAGES$/m)[0];
    const raw = dossier.split(/^## SOURCE \d+: /m).slice(1);
    if (raw.length !== own.length || sourceTexts(dossier, '').size !== own.length) throw new Error('the dossier and its list of sources differ');
    const draft = readJson(`${work}drafts/${id}.json`);
    const more = draft.more ?? [];
    bad = more.flatMap((s, i) => checkMore(s).map((b) => `w${i + 1}: ${b}`));
    if (more.length < 2) bad.push('more: two sources or more that are not Wikipedia');
    const all = [...own, ...more.map(({ title, url, date, publisher }) => ({ title, url, date, publisher }))];
    const plainRef = (r) => { const m = /^w(\d+)$/.exec(r); return m ? own.length + Number(m[1]) : r; };
    const { parts, more: _, ...rest } = draft;
    const plain = { ...rest, parts: (parts ?? []).map((p) => ({ ...p, refs: (p.refs ?? []).map(plainRef), proof: (p.proof ?? []).map((q) => ({ ...q, ref: plainRef(q.ref) })) })) };
    bad.push(...checkGroup(plain, all.length, GROUP_LIST.map((g) => g.id)), ...checkGroupSources(plain, [...raw, ...more.map((s) => `${s.title}\n${s.publisher}\n${s.date}\n${s.text}`)], [name, short ?? '', ...on.map(([, n]) => n)]));
    more.forEach((s, i) => { if (!plain.parts.some((p) => p.refs.includes(own.length + i + 1))) bad.push(`w${i + 1}: no part uses it`); });
    if (!bad.length && !onlyCheck) {
      const order = [];
      const number = (r) => (order.includes(r) ? order.indexOf(r) + 1 : order.push(r));
      const { asOf, kind, summary, facts, links } = plain;
      const page = {
        id, name, short, on, asOf, kind, summary, facts,
        parts: plain.parts.map((p) => ({ title: p.title, text: p.text, refs: [...new Set(p.refs.map(number))].sort((a, b) => a - b) })), links,
      };
      page.sources = order.map((r) => all[r - 1]);
      writeFileSync(`${out}${id}.json`, `${JSON.stringify(page, null, 1)}\n`);
    }
  } catch (e) {
    bad = [e.message];
  }
  if (bad.length) problems += 1;
  console.log(bad.length ? `${id}:\n${bad.map((b) => `  - ${b}`).join('\n')}` : `${id}: good`);
}
if (!onlyCheck) {
  const index = GROUP_LIST.filter((g) => existsSync(`${out}${g.id}.json`)).map(({ id, name, short, on }) => ({ id, name, short, kind: readJson(`${out}${id}.json`).kind, on }));
  writeFileSync(`${out}index.json`, `${JSON.stringify(index)}\n`);
}
if (problems) process.exitCode = 1;
