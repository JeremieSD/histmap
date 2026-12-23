// Claims and results -> the list of forecasts: npm run briefings:forecasts [-- --check] [-- id id ...]
// Reads briefings-work/forecasts/<country>.json (new claims) and briefings-work/forecasts/results.json (WRITING.md), and
// puts them in public/briefings/forecasts.json. A claim that is there stays as it is. What is read goes to
// briefings-work/forecasts/done/, because the numbers of the statements are those of the page of today. `--check` changes
// no file; `--keep` leaves the drafts where they are.
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COUNTRY_LIST } from '../countries.mjs';
import { isoDay } from '../../../src/countries/model.js';
import { addResults, checkChance, checkClaim, statementsOf } from './check.mjs';
import { FILE, readForecasts, saveForecasts } from './store.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const args = process.argv.slice(2);
const onlyCheck = args.includes('--check');
const ids = args.filter((a) => !a.startsWith('--'));
const work = `${root}briefings-work/forecasts/`;
const RESULTS = `${work}results.json`;
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const draftOf = (id) => `${work}${id}.json`;

const forecasts = readForecasts();
let problems = 0;
const read = [];
if (existsSync(RESULTS)) {
  const bad = addResults(forecasts, readJson(RESULTS));
  if (bad.length) problems += 1;
  else read.push(RESULTS);
  console.log(bad.length ? `results.json:\n${bad.map((b) => `  - ${b}`).join('\n')}` : 'results.json: good');
}
for (const { id } of COUNTRY_LIST.filter((c) => (ids.length ? ids.includes(c.id) : existsSync(draftOf(c.id))))) {
  const bad = [];
  try {
    const page = readJson(`${root}public/briefings/pages/${id}.json`);
    const statements = statementsOf(page);
    const known = new Set([...forecasts.items.flatMap((f) => f.of), ...Object.keys(forecasts.noTest)]);
    const input = readJson(draftOf(id));
    const { claims: draft = [], rate = {}, add = [] } = Array.isArray(input) ? { claims: input } : input;
    const put = (c, more, where) => {
      bad.push(...checkClaim(c, isoDay()).map((b) => `${where}, ${b}`));
      if (c.why === undefined) bad.push(`${where}, why: no text`);
      if (forecasts.items.some((f) => f.country === id && f.claim === c.claim?.trim())) { bad.push(`${where}: this claim is there already`); return; }
      const n = 1 + Math.max(0, ...forecasts.items.filter((f) => f.country === id).map((f) => Number(f.id.slice(id.length + 1))));
      forecasts.items.push({ id: `${id}-${n}`, country: id, said: isoDay(), ...more, claim: `${c.claim}`.trim(), by: c.by, test: `${c.test}`.trim(), p: c.p, why: `${c.why}`.trim(), ...(c.who && { who: c.who }), ...(c.plan && { plan: true }), result: null });
    };
    // The claims of the first day had no percentage.
    for (const f of forecasts.items.filter((x) => x.country === id && x.p === undefined && !x.result)) {
      const r = rate[f.id];
      bad.push(...checkChance(r?.p).map((b) => `rate ${f.id}, ${b}`));
      const { result, ...rest } = f;
      for (const k of Object.keys(f)) delete f[k];
      Object.assign(f, rest, { p: r?.p }, r?.plan && { plan: true }, r?.who && { who: r.who }, { result });
      if (r?.who && !f.claim.includes(r.who)) bad.push(`rate ${f.id}: "${r.who}" is not in the claim`);
    }
    for (const x of Object.keys(rate)) if (!forecasts.items.some((f) => f.id === x && f.country === id)) bad.push(`rate ${x}: no such claim`);
    for (const x of draft) if (!statements.some((s) => s.n === x.of)) bad.push(`of ${x.of}: is no "likely" or "possible" item`);
    for (const s of statements) {
      const entry = draft.filter((x) => x.of === s.n);
      if (known.has(s.key)) continue;
      if (entry.length !== 1) { bad.push(`item ${s.n}: ${entry.length} entries: "${s.text.slice(0, 70)}..."`); continue; }
      const { claims, none, same } = entry[0];
      if (same) {
        // The page says the same with other words: the old claim stays, with its first day.
        for (const x of same) {
          const old = forecasts.items.find((f) => f.id === x && f.country === id && !f.result);
          if (old) old.of.push(s.key); else bad.push(`item ${s.n}: "${x}" is no waiting claim of ${id}`);
        }
        continue;
      }
      if (none) {
        if (claims?.length) bad.push(`item ${s.n}: "claims" or "none", not the two`);
        const n = none.trim().split(/\s+/).length;
        if (n < 4 || n > 25) bad.push(`item ${s.n}: "none" has ${n} words`);
        forecasts.noTest[s.key] = none;
        continue;
      }
      if (!Array.isArray(claims) || !claims.length || claims.length > 2) { bad.push(`item ${s.n}: one or two claims`); continue; }
      for (const c of claims) put(c, { likelihood: s.likelihood, of: [s.key] }, `item ${s.n}`);
    }
    add.forEach((c, i) => put(c, { of: [] }, `add ${i + 1}`));
  } catch (e) {
    bad.push(e.message);
  }
  if (bad.length) problems += 1; else read.push(draftOf(id));
  console.log(bad.length ? `${id}:\n${bad.map((b) => `  - ${b}`).join('\n')}` : `${id}: good`);
}
if (problems) process.exitCode = 1;
else if (!onlyCheck) {
  saveForecasts(forecasts);
  if (!args.includes('--keep')) {
    mkdirSync(`${work}done/`, { recursive: true });
    for (const file of read) renameSync(file, `${work}done/${isoDay()}-${file.slice(work.length)}`);
  }
  console.log(`${FILE}: ${forecasts.items.length} claims`);
}
