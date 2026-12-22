// Which country pages must be written again? npm run briefings:due
// Compares the leaders and the election dates on Wikipedia with those of the last look (scripts/briefings/watch.json,
// in git), looks for votes that are over, and prints the news since the last look. UPDATING.md says what to do with it.
//   --done [id ...]    the run is finished: today's values become "the last look". A country with an open reason stays
//                      open, unless its page is new or its id is given here (= looked at, no change necessary).
//   --today 2027-01-03 only to try it out: writes no file
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { formatDate, isoDay } from '../../src/countries/model.js';
import { COUNTRY_LIST } from './countries.mjs';
import { createFetcher } from './fetch.mjs';
import { daysOf, electionRows, leadersOf, newsOf, passedEvents, planRun, portalOf, reasonsOf, rowOf, voteLine } from './watch.mjs';
import { createWikipedia } from './wikipedia.mjs';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const STATE = at('watch.json');
const NOW = at('../../briefings-work/watch-now.json');
const ELECTIONS = 'List of next general elections';
const MAX_NEWS_DAYS = 14;
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

const args = process.argv.slice(2);
const option = args.indexOf('--today');
const today = option < 0 ? isoDay() : args.splice(option, 2)[1];
const done = args.includes('--done') && option < 0;
const looked = args.filter((a) => !a.startsWith('--'));
for (const id of looked) if (!COUNTRY_LIST.some((c) => c.id === id)) throw new Error(`no country "${id}"`);
const pages = COUNTRY_LIST.map((c) => readJson(at(`../../public/briefings/pages/${c.id}.json`)));
const state = existsSync(STATE) ? readJson(STATE) : { checked: today, countries: {} };

/** One country in a line, so that git shows what changed. */
const save = (file, { checked, countries }) => writeFileSync(file, `{"checked": "${checked}", "countries": {\n${Object.entries(countries).map(([id, v]) => `${JSON.stringify(id)}: ${JSON.stringify(v)}`).join(',\n')}\n}}\n`);

if (done) {
  const now = readJson(NOW);
  const open = [];
  for (const page of pages) {
    const { id } = page;
    const isNew = page.asOf >= now.checked;
    if (!looked.includes(id) && !isNew && state.countries[id] && reasonsOf(page, state.countries[id], now.countries[id], now.checked).length) open.push(id);
    else state.countries[id] = now.countries[id];
  }
  state.checked = now.checked;
  save(STATE, state);
  console.log(`watch.json: the last look is ${now.checked}. ${open.length ? `Still open: ${open.join(', ')}` : 'No country is open.'}`);
} else {
  const { load, fillLeaders, page } = createWikipedia(createFetcher({ dir: at('../../briefings-work/cache'), maxAgeHours: 6, pauseMs: 3000 }));
  // From the day of the last look: its news page was not complete then.
  const first = isoDay(new Date(Date.parse(today) - MAX_NEWS_DAYS * 86_400_000));
  const days = daysOf(state.checked > first ? state.checked : first, today < isoDay() ? today : isoDay());
  await load([ELECTIONS, ...COUNTRY_LIST.map((c) => c.title), ...days.map(portalOf)]);
  await fillLeaders(COUNTRY_LIST.map((c) => c.title));
  const rows = electionRows(page(ELECTIONS).text);
  const countries = Object.fromEntries(COUNTRY_LIST.map((c) => {
    if (!page(c.title)) throw new Error(`${c.id}: no article ${c.title}`);
    return [c.id, { leaders: leadersOf(page(c.title).text), votes: voteLine(rowOf(c, rows)) }];
  }));
  if (option < 0) save(NOW, { checked: today, countries });
  if (option < 0 && !Object.keys(state.countries).length) {
    save(STATE, { checked: today, countries });
    console.log('watch.json: made, with the values of today');
  }

  const { now, later, turn, soon } = planRun(pages, state.countries, countries, today);
  const list = (items, empty) => items.join('\n') || empty;
  const why = ({ page: p, reasons }) => `- ${p.id} (page of ${p.asOf})\n${reasons.map((r) => `  - ${r.text}`).join('\n')}`;
  const passed = pages.flatMap((p) => passedEvents(p, state.checked, today).map((c) => `- ${p.id}: ${formatDate(c.date)}, ${c.text}`));
  const news = days.flatMap((d) => newsOf(page(portalOf(d))?.text, d)).map((n) => `- ${n.day} [${n.ids.join(', ') || '?'}] ${n.text}`);
  console.log(`# Country pages on ${today} (last look: ${state.checked})

## Out of date (${now.length + later.length})
${list(now.map(why), 'None.')}
${later.length ? `\nNot in this run, because ${now.length} pages are the limit: ${later.map((x) => x.page.id).join(', ')}\n` : ''}
## Their turn, because they are the oldest (${turn.length})
${list(turn.map((p) => `- ${p.id} (page of ${p.asOf})`), 'None.')}

## A vote in the next days: not now, but after it
${list(soon.map((p) => `- ${p.id}: ${p.next.what}, ${formatDate(p.next.date)}`), 'None.')}

## Events of the pages that are over: does the page need a change?
${list(passed, 'None.')}

## News since ${state.checked}: does it make a page wrong?
${list(news, 'None.')}`);
}
