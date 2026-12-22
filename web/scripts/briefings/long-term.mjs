// Long-term figures of the Countries tab: npm run briefings:long-term -> public/briefings/long-term.json.
// Population, fertility and age: UN World Population Prospects (estimates, then the medium projection to 2100) and
// people who use generative AI: Microsoft, both from Our World in Data. Jobs exposed to generative AI: ILOSTAT.
// Deaths in armed conflicts, by the place where they happened: Uppsala Conflict Data Program, from Our World in Data.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COUNTRY_LIST } from './countries.mjs';
import { createFetcher } from './fetch.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const get = createFetcher({ dir: `${root}briefings-work/cache`, pauseMs: 500 });
const today = new Date().toISOString().slice(0, 10);
const NOW = Number(today.slice(0, 4));
// The deaths of a year: provisional to September in autumn, final about in the next June. The page says "from January
// to September", so in another month this script would give a wrong number with a good look.
if (Number(today.slice(5, 7)) < 10) throw new Error('run this only from October to December (see the comment)');
const YEARS = Array.from({ length: 31 }, (_, i) => 1950 + i * 5); // the points of the lines
const round = (v, digits) => Number(v.toFixed(digits));

/** Lines of a CSV as arrays of cells; a cell in quotation marks can hold commas. */
const rowsOf = (text) => text.trim().split(/\r?\n/).map((line) => [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] ?? m[2]).replace(/""/g, '"')));

/** A chart of Our World in Data: iso3 -> [{ at (a year or a day), values (the columns after the first three) }]. */
async function chart(slug) {
  const [head, ...rows] = rowsOf(await get(`https://ourworldindata.org/grapher/${slug}.csv?useColumnShortNames=true`));
  const out = new Map();
  for (const [, code, at, ...cells] of rows) {
    if (!code) continue;
    if (!out.has(code)) out.set(code, []);
    out.get(code).push({ at, values: cells.map((c) => (c === '' ? null : Number(c))) });
  }
  return { columns: head.slice(3), of: (iso3) => out.get(iso3 === 'XKX' ? 'OWID_KOS' : iso3) ?? [] };
}

/** year -> value: the estimate, or the projection of the medium variant. `match` chooses the columns. */
function byYear(data, iso3, match = /./) {
  const use = data.columns.map((c, i) => (match.test(c) ? i : -1)).filter((i) => i >= 0);
  return new Map(data.of(iso3).map(({ at, values }) => [Number(at), use.map((i) => values[i]).find((v) => v !== null)]).filter(([, v]) => v !== undefined));
}

/** Share of the workers whose occupation is exposed to generative AI (all four levels, and the highest): iso3 -> { v, high, y }. */
async function exposure() {
  const [head, ...rows] = rowsOf(await get('https://rplumber.ilo.org/data/indicator/?id=EMP_TEMP_SEX_GAI_NB_A&timefrom=2015&sex=SEX_T&type=code&format=.csv'));
  const col = (name) => head.indexOf(name);
  const all = new Map(); // iso3 -> year -> level -> thousands
  for (const r of rows) {
    if (r[col('sex')] !== 'SEX_T' || r[col('obs_value')] === '') continue;
    const [iso3, year] = [r[col('ref_area')], Number(r[col('time')])];
    if (!all.has(iso3)) all.set(iso3, new Map());
    if (!all.get(iso3).has(year)) all.get(iso3).set(year, { weak: new Set() });
    const level = r[col('classif1')].replace('GAI_GRADIENT_', '');
    all.get(iso3).get(year)[level] = Number(r[col('obs_value')]);
    if (r[col('obs_status')] === 'U') all.get(iso3).get(year).weak.add(level);
  }
  const out = new Map();
  for (const [iso3, years] of all) {
    for (const y of [...years.keys()].sort((a, b) => b - a)) {
      const { TOTAL, weak, ...level } = years.get(y);
      // X: occupations that are not exposed (or not known). Almost none = the country codes its jobs in another way.
      if (!(level.X / TOTAL > 0.3)) continue;
      const exposed = [1, 2, 3, 4].map((n) => level[n]);
      if (!TOTAL || exposed.some((v) => v === undefined)) continue;
      // The office marks a value from few answers as not reliable: the highest level is often such a value.
      const good = !weak.has('4') && !weak.has('TOTAL');
      out.set(iso3, { v: round((exposed.reduce((a, b) => a + b, 0) / TOTAL) * 100, 0), ...(good && { high: round((level[4] / TOTAL) * 100, 1) }), y });
      break;
    }
  }
  return out;
}

const [population, fertility, age, groups, ai, deaths, exposed] = [
  await chart('population-with-un-projections'), await chart('fertility-rate-with-projections'), await chart('median-age'),
  await chart('population-young-working-elderly-with-projections'), await chart('estimated-share-people-generative-ai'),
  await chart('deaths-in-armed-conflicts-by-country'), await exposure(),
];

const people = (v) => (v >= 1e6 ? Math.round(v / 1e4) * 1e4 : v >= 1e4 ? Math.round(v / 100) * 100 : v);
const countries = {};
for (const { id, iso3 } of COUNTRY_LIST) {
  const entry = {};
  const at = (map, digits) => Object.fromEntries([NOW, 2050, 2100].map((y) => [y, round(map.get(y), digits)]));
  const line = (map, digits) => YEARS.map((y) => round(map.get(y), digits));
  const pop = byYear(population, iso3);
  // The few hundred citizens of the Vatican are appointed, not born: a projection says nothing.
  if (pop.has(2100) && id !== 'vatican-city') {
    const ahead = [...pop].filter(([y]) => y >= NOW);
    const [y, v] = ahead.reduce((best, p) => (p[1] > best[1] ? p : best));
    entry.population = {
      at: { [NOW]: people(pop.get(NOW)), 2050: people(pop.get(2050)), 2100: people(pop.get(2100)) },
      line: YEARS.map((year) => people(pop.get(year))),
      // The year with the most people from now on; at the ends of the line it is no peak.
      ...(y > NOW && y < 2100 && { peak: { y, v: people(v) } }),
      ...(y === NOW && { falls: true }),
    };
    const born = byYear(fertility, iso3);
    entry.fertility = { at: at(born, 1), line: line(born, 2) };
    entry.age = at(byYear(age, iso3), 0);
    const [young, work, old] = [/0_14|0-14/, /15_64|15-64/, /65/].map((m) => byYear(groups, iso3, new RegExp(`age_(${m.source})`)));
    const share = (part) => Object.fromEntries([NOW, 2050, 2100].map((year) => [year, round((part.get(year) / (young.get(year) + work.get(year) + old.get(year))) * 100, 0)]));
    entry.old = share(old);
    entry.work = share(work);
  }
  const users = ai.of(iso3).map((p) => ({ day: p.at, v: p.values[0] })).filter((p) => p.v !== null).sort((a, b) => a.day.localeCompare(b.day));
  if (users.length) entry.ai = { v: round(users.at(-1).v, 0), day: users.at(-1).day, ...(users.length > 1 && { before: { v: round(users[0].v, 0), day: users[0].day } }) };
  const jobs = exposed.get(iso3 === 'XKX' ? 'KOS' : iso3);
  if (jobs) entry.exposed = jobs;
  const killed = byYear(deaths, iso3);
  if (killed.get(NOW - 1) > 0 || killed.get(NOW) > 0) entry.deaths = { [NOW - 1]: killed.get(NOW - 1), [NOW]: killed.get(NOW) };
  countries[id] = entry;
}

const owid = (slug) => `https://ourworldindata.org/grapher/${slug}`;
const out = {
  made: today,
  now: NOW,
  years: YEARS,
  sources: {
    un: { title: 'UN World Population Prospects 2024, medium projection, by Our World in Data', url: owid('population-with-un-projections'), licence: 'CC BY 4.0' },
    microsoft: { title: 'Microsoft AI Diffusion, by Our World in Data', url: owid('estimated-share-people-generative-ai'), licence: 'CC BY 4.0' },
    ilo: { title: 'ILOSTAT: employment by exposure to generative AI', url: 'https://ilostat.ilo.org/data/', licence: 'CC BY 4.0' },
    ucdp: { title: 'Uppsala Conflict Data Program, by Our World in Data', url: owid('deaths-in-armed-conflicts-by-country'), licence: 'CC BY 4.0' },
  },
  countries,
};
writeFileSync(`${root}public/briefings/long-term.json`, `${JSON.stringify(out)}\n`);
console.log(`long-term.json: ${COUNTRY_LIST.length} countries`);
for (const key of ['population', 'ai', 'exposed', 'deaths']) {
  const no = COUNTRY_LIST.filter((c) => !countries[c.id][key]).map((c) => c.id);
  console.log(`${key}: ${COUNTRY_LIST.length - no.length}; not for ${key === 'deaths' ? `${no.length} countries` : no.join(' ') || '-'}`);
}
