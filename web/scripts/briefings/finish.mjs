// Drafts -> pages: npm run briefings:finish [-- id id ...]
// Reads briefings-work/drafts/<id>.json, checks each draft against its dossier, puts the sources that it uses in
// (numbered again from 1), and writes public/briefings/pages/<id>.json. Then makes public/briefings/index.json from
// all pages. A draft with a problem is not written; `--check` writes nothing.
// The refs of a draft: 3 = SOURCE 3 of the dossier, "p1" = the first source in scripts/briefings/programmes/<id>.json.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkAgainstDossier, checkPage, checkProgramme } from './check.mjs';
import { COUNTRY_LIST } from './countries.mjs';
import { indexEntry } from './index-entry.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const work = `${root}briefings-work/`;
const pages = `${root}public/briefings/pages/`;
mkdirSync(pages, { recursive: true });
const args = process.argv.slice(2);
const onlyCheck = args.includes('--check');
const ids = args.filter((a) => !a.startsWith('--'));
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const programmes = fileURLToPath(new URL('programmes/', import.meta.url));

/** The sources for the aims of the parties. They have their own numbers, so a new dossier does not move them. */
function programmeSources(id) {
  const file = `${programmes}${id}.json`;
  if (!existsSync(file)) return [];
  const list = readJson(file);
  list.forEach((s, i) => {
    const bad = checkProgramme(s);
    if (bad.length) throw new Error(`programmes/${id}.json, source p${i + 1}: ${bad.join('; ')}`);
  });
  return list;
}

/** "p2" -> the number after the sources of the dossier. */
function plainRefs(draft, count) {
  const change = (item) => (item && Array.isArray(item.refs)
    ? { ...item, refs: item.refs.map((r) => (/^p\d+$/.test(r) ? count + Number(r.slice(1)) : r)) } : item);
  return {
    ...draft, situation: draft.situation?.map(change), calendar: draft.calendar?.map(change), expected: draft.expected?.map(change),
    partiesNote: change(draft.partiesNote), parties: draft.parties?.map(change),
  };
}

/** Keeps the used sources, and gives them the numbers 1, 2, ... in the order of the page. */
function withSources(draft, all) {
  const order = [];
  const number = (r) => {
    if (!order.includes(r)) order.push(r);
    return order.indexOf(r) + 1;
  };
  const renumber = (item) => ({ ...item, refs: [...new Set(item.refs)].map(number).sort((a, b) => a - b) });
  const page = {
    ...draft,
    situation: draft.situation.map(renumber), calendar: draft.calendar.map(renumber), expected: draft.expected.map(renumber),
    partiesNote: draft.partiesNote ? renumber(draft.partiesNote) : null, parties: draft.parties.map(renumber),
  };
  page.sources = order.map((r) => {
    const { title, url, date, publisher } = all[r - 1];
    return { title, url, date, ...(publisher && { publisher }) };
  });
  return page;
}

let problems = 0;
const wanted = ids.length ? ids : COUNTRY_LIST.map((c) => c.id).filter((id) => existsSync(`${work}drafts/${id}.json`));
for (const id of wanted) {
  const { name } = COUNTRY_LIST.find((c) => c.id === id) ?? {};
  let bad;
  try {
    if (!name) throw new Error('not in countries.mjs');
    const own = readJson(`${work}dossiers/${id}.sources.json`);
    const more = programmeSources(id);
    const all = [...own, ...more];
    const draft = plainRefs(readJson(`${work}drafts/${id}.json`), own.length);
    bad = checkPage(draft, all.length);
    if (!bad.length) bad = checkAgainstDossier(draft, [readFileSync(`${work}dossiers/${id}.md`, 'utf8'), ...more.map((m) => `${m.title}\n${m.date}\n${m.text}`)].join('\n'));
    if (!bad.length && !onlyCheck) writeFileSync(`${pages}${id}.json`, `${JSON.stringify({ id, name, ...withSources(draft, all) }, null, 1)}\n`);
  } catch (e) {
    bad = [e.message];
  }
  if (bad.length) {
    problems += 1;
    console.log(`${id}:\n${bad.map((b) => `  - ${b}`).join('\n')}`);
  } else console.log(`${id}: good`);
}
if (!onlyCheck) {
  const have = new Set(readdirSync(pages).map((f) => f.replace(/\.json$/, '')));
  const list = COUNTRY_LIST.filter((c) => have.has(c.id)).map((c) => indexEntry(c, readJson(`${pages}${c.id}.json`)))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  writeFileSync(`${root}public/briefings/index.json`, `[\n${list.map((e) => JSON.stringify(e)).join(',\n')}\n]\n`);
  console.log(`index.json: ${list.length} of ${COUNTRY_LIST.length} countries`);
}
if (problems) process.exitCode = 1;
