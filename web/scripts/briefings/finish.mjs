// Drafts -> pages: npm run briefings:finish [-- id id ...]
// Reads briefings-work/drafts/<id>.json, checks each draft against its two dossiers, puts the sources that it uses in
// (numbered again from 1), and writes public/briefings/pages/<id>.json. Then makes public/briefings/index.json from
// all pages. A draft with a problem is not written; `--check` writes nothing.
// It keeps the dossiers and the proofs of each written page in briefings-work/written/: briefings:renew begins with them.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkAgainstDossier, checkPage, checkProgramme } from './check.mjs';
import { COUNTRY_LIST } from './countries.mjs';
import { indexEntry } from './index-entry.mjs';
import { plainRefs, withSources } from './refs.mjs';
import { keptDossier } from './text.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const work = `${root}briefings-work/`;
const pages = `${root}public/briefings/pages/`;
mkdirSync(pages, { recursive: true });
for (const kind of ['dossiers', 'dossiers-long', 'verify']) mkdirSync(`${work}written/${kind}`, { recursive: true });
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

let problems = 0;
const wanted = ids.length ? ids : COUNTRY_LIST.map((c) => c.id).filter((id) => existsSync(`${work}drafts/${id}.json`));
for (const id of wanted) {
  const { name } = COUNTRY_LIST.find((c) => c.id === id) ?? {};
  let bad;
  try {
    if (!name) throw new Error('not in countries.mjs');
    const own = readJson(`${work}dossiers/${id}.sources.json`);
    const long = readJson(`${work}dossiers-long/${id}.sources.json`);
    const more = programmeSources(id);
    const all = [...own, ...long, ...more];
    const draft = plainRefs(readJson(`${work}drafts/${id}.json`), { l: own.length, p: own.length + long.length });
    bad = checkPage(draft, all.length);
    if (!bad.length) bad = checkAgainstDossier(draft, [readFileSync(`${work}dossiers/${id}.md`, 'utf8'), readFileSync(`${work}dossiers-long/${id}.md`, 'utf8'), ...more.map((m) => `${m.title}\n${m.date}\n${m.text}`)].join('\n'));
    if (!bad.length && !onlyCheck) {
      writeFileSync(`${pages}${id}.json`, `${JSON.stringify({ id, name, ...withSources(draft, all) }, null, 1)}\n`);
      for (const [kind, sources] of [['dossiers', own], ['dossiers-long', long]]) {
        writeFileSync(`${work}written/${kind}/${id}.md`, keptDossier(readFileSync(`${work}${kind}/${id}.md`, 'utf8'), sources));
        copyFileSync(`${work}${kind}/${id}.sources.json`, `${work}written/${kind}/${id}.sources.json`);
      }
      if (existsSync(`${work}verify/${id}.json`)) copyFileSync(`${work}verify/${id}.json`, `${work}written/verify/${id}.json`);
    }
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
