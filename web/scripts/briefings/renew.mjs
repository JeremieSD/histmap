// Begins a new version of country pages: npm run briefings:renew -- id id ...
// 1. Gets new dossiers (dossiers.mjs, dossiers-long.mjs).
// 2. Writes briefings-work/drafts/<id>.json: the page of the site, with the refs of the new dossiers and today as asOf.
//    A source that the new dossiers do not have gives the ref "gone: <title>": briefings:finish refuses it.
// 3. Moves the refs of the proofs of the armed part (briefings-work/verify/<id>.json) in the same way.
// 4. Writes briefings-work/new/<id>.md: only what the new dossiers have and the old ones did not (+), and what is gone (-).
// It changes no page: briefings:finish does, after the texts are corrected. A second start begins again from the page.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isoDay } from '../../src/countries/model.js';
import { GONE, draftOf, eachItem, moveProofs } from './refs.mjs';
import { dossierNews, flat, quoteParts, sourceTexts } from './text.mjs';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const work = at('../../briefings-work/');
const read = (file) => readFileSync(file, 'utf8');
const readJson = (file, none) => (none !== undefined && !existsSync(file) ? none : JSON.parse(read(file)));
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 1)}\n`);

const ids = process.argv.slice(2);
const pageFile = (id) => at(`../../public/briefings/pages/${id}.json`);
if (!ids.length || ids.some((id) => !existsSync(pageFile(id)))) throw new Error('give the ids of countries that have a page');
for (const script of ['dossiers.mjs', 'dossiers-long.mjs']) {
  const { status } = spawnSync(process.execPath, [at(script), ...ids], { stdio: 'inherit', env: { ...process.env, BRIEFINGS_MAX_AGE_HOURS: '6' } });
  if (status) throw new Error(`${script} failed`);
}
for (const dir of ['drafts', 'new', 'verify']) mkdirSync(`${work}${dir}`, { recursive: true });

for (const id of ids) {
  const page = readJson(pageFile(id));
  const sourcesOf = (dir) => ({ own: readJson(`${work}${dir}dossiers/${id}.sources.json`, []), long: readJson(`${work}${dir}dossiers-long/${id}.sources.json`, []), more: readJson(at(`programmes/${id}.json`), []) });
  const [before, now] = [sourcesOf('written/'), sourcesOf('')];
  const draft = draftOf(page, now, isoDay());
  writeJson(`${work}drafts/${id}.json`, draft);

  const proofs = readJson(`${work}written/verify/${id}.json`, null);
  if (proofs && before.long.length) {
    const texts = sourceTexts(read(`${work}dossiers/${id}.md`), read(`${work}dossiers-long/${id}.md`), now.more);
    const has = (ref, quote) => quoteParts(quote).every((q) => texts.get(String(ref)).includes(flat(q)));
    writeJson(`${work}verify/${id}.json`, moveProofs(proofs, before, now, has));
  }

  const gone = new Set();
  eachItem(draft, (item) => { for (const r of item.refs) if (String(r).startsWith(GONE)) gone.add(r); return item; });
  const parts = ['dossiers', 'dossiers-long'].map((dir) => {
    const file = `${work}written/${dir}/${id}.md`;
    return dossierNews(existsSync(file) ? read(file) : '', read(`${work}${dir}/${id}.md`));
  });
  const head = `# ${page.name} (${id}): what is new since the page of ${page.asOf}\n\nRefs with no source now: ${[...gone].join('; ') || 'none'}\n`;
  writeFileSync(`${work}new/${id}.md`, `${head}\n${parts.join('\n')}\n`);
  console.log(`${id}: page of ${page.asOf}, ${Math.round(parts.join('').length / 1000)} k characters are new, ${gone.size} refs with no source`);
}
