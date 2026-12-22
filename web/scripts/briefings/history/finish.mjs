// Drafts -> histories: npm run history:finish [-- [--check] id id ...]
// Reads briefings-work/history/drafts/<id>.json, checks it, draws the small maps from the border data, and writes
// public/briefings/history/<id>.json. A draft with a problem is not written; `--check` writes nothing and says for each
// map which states it shows on the land of the country. The proofs stay in the drafts: they are not on the site.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COUNTRY_LIST } from '../countries.mjs';
import { sourceTexts } from '../text.mjs';
import { checkAgainstSources, checkHistory, yearsOf } from './check.mjs';
import { outlineOf, smallMap, smallView } from './small-map.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const work = `${root}briefings-work/history/`;
const args = process.argv.slice(2);
const onlyCheck = args.includes('--check');
const ids = args.filter((a) => !a.startsWith('--'));
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const { years: snapshots, countries: land } = readJson(`${work}land.json`);
const figures = readJson(`${root}public/briefings/figures.json`).countries;

/** The states that a map shows on the land of the country: [[name, share], ...], the four largest from 10% on; when
 *  there is none, the largest small one (a trading post on the coast). `drawn(name)`: the map has a colour for it. */
const shownOn = (id, year, drawn = () => true) => {
  const all = (land[id][year] ?? []).filter(([name]) => drawn(name));
  const large = all.filter(([, share]) => share >= 10).slice(0, 4);
  return large.length ? large : all.slice(0, 1);
};

let areas;
const byYear = new Map();
/** The outline of a country, and its small map for a year. */
async function drawer(id) {
  areas ??= await import('./areas.mjs');
  const { countriesToday, polygonsIn, SNAPSHOTS } = areas;
  if (!byYear.has('today')) byYear.set('today', countriesToday());
  const statesOf = (year) => { if (!byYear.has(year)) byYear.set(year, polygonsIn(year)); return byYear.get(year); };
  const view = smallView(byYear.get('today').get(id) ?? [], figures[id].at.slice(0, 2), statesOf(SNAPSHOTS.at(-1)));
  return { outline: outlineOf(view), draw: (year) => smallMap(view, statesOf(year)) };
}

function withSources(draft, all) {
  const order = [];
  const number = (r) => (order.includes(r) ? order.indexOf(r) + 1 : order.push(r));
  const points = draft.points.map(({ when, title, text, refs, map }) => ({ when, title, text, refs: refs.map(number).sort((a, b) => a - b), map }));
  return { asOf: draft.asOf, lead: draft.lead, points, sources: order.map((r) => { const { title, url, date } = all[r - 1]; return { title, url, date }; }) };
}

let problems = 0;
const wanted = ids.length ? ids : COUNTRY_LIST.map((c) => c.id).filter((id) => existsSync(`${work}drafts/${id}.json`));
if (!onlyCheck) mkdirSync(`${root}public/briefings/history`, { recursive: true });
for (const id of wanted) {
  let bad;
  let draft;
  try {
    const { name } = COUNTRY_LIST.find((c) => c.id === id) ?? {};
    if (!name) throw new Error('not in countries.mjs');
    const all = readJson(`${work}dossiers/${id}.sources.json`);
    // What the page says about today and what the map shows are no sources.
    const dossier = readFileSync(`${work}dossiers/${id}.md`, 'utf8').split(/^## TODAY /m)[0];
    const raw = dossier.split(/^## SOURCE \d+: /m).slice(1);
    if (raw.length !== all.length || sourceTexts(dossier, '').size !== all.length) throw new Error('the dossier and its list of sources differ');
    draft = readJson(`${work}drafts/${id}.json`);
    bad = [...checkHistory(draft, all.length, snapshots), ...checkAgainstSources(draft, raw, name)];
    if (!bad.length && !onlyCheck) {
      const page = withSources(draft, all);
      const { outline, draw } = await drawer(id);
      for (const p of page.points) {
        if (p.map === null) {
          // A link to the big map in these years; its first year is the first one of the border data.
          const [from, to] = yearsOf(p.when);
          if (to > snapshots[0]) p.years = [Math.max(from, snapshots[0]), to];
          continue;
        }
        const year = p.map;
        const { land: unnamed, states } = draw(year);
        const colourOf = new Map(states.map((s) => [s.label, s.colour]));
        p.map = {
          year,
          // The big map shows these borders as dashed lines: the last ones before the event.
          before: snapshots.filter((y) => y < Math.min(year, yearsOf(p.when)[0])).at(-1) ?? null,
          on: shownOn(id, year, (label) => colourOf.has(label)).map(([label]) => [label, colourOf.get(label)]),
          land: unnamed, states: states.map((s) => [s.label, s.colour, s.d]),
        };
      }
      const { asOf, lead, points, sources } = page;
      // One line for each point and for each state, so that a change is easy to see in git.
      const line = (p) => {
        const { map, ...rest } = p;
        if (!map) return `  ${JSON.stringify(p)}`;
        const { states, ...small } = map;
        return `  ${JSON.stringify(rest).slice(0, -1)}, "map": ${JSON.stringify(small).slice(0, -1)}, "states": [\n${states.map((x) => `    ${JSON.stringify(x)}`).join(',\n')}\n  ]}}`;
      };
      const text = `{\n "id": ${JSON.stringify(id)},\n "asOf": ${JSON.stringify(asOf)},\n "lead": ${JSON.stringify(lead)},\n "outline": ${JSON.stringify(outline)},\n "points": [\n${points.map(line).join(',\n')}\n ],\n "sources": [\n${sources.map((x) => `  ${JSON.stringify(x)}`).join(',\n')}\n ]\n}\n`;
      JSON.parse(text);
      writeFileSync(`${root}public/briefings/history/${id}.json`, text);
    }
  } catch (e) {
    bad = [e.message];
  }
  if (bad.length) {
    problems += 1;
    console.log(`${id}:\n${bad.map((b) => `  - ${b}`).join('\n')}`);
  } else {
    console.log(`${id}: good`);
    if (onlyCheck) for (const p of draft.points) console.log(`    ${p.when}: ${p.map === null ? 'no map' : `the borders of ${p.map} show ${shownOn(id, p.map).map(([n, v]) => `${n} ${v}%`).join(', ') || 'NO STATE HERE'}`}`);
  }
}
if (problems) process.exitCode = 1;
