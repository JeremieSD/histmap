// Figures of the Countries tab: npm run briefings:figures -> public/briefings/figures.json.
// Growth with its forecast: OECD Economic Outlook where it has the country, else World Bank (World Development
// Indicators to the last year, Global Economic Prospects for the forecast). All other figures: World Bank.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { COUNTRY_LIST } from './countries.mjs';
import { createFetcher } from './fetch.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const FIRST_YEAR = 2019;
const get = createFetcher({ dir: `${root}briefings-work/cache` });
const today = new Date().toISOString().slice(0, 10);
const thisYear = Number(today.slice(0, 4));
// Until about July the statistics have no final value for last year: it is a forecast too.
const firstForecast = Number(today.slice(5, 7)) < 7 ? thisYear - 1 : thisYear;

/** World Bank series of all countries: iso3 -> [{ y, v, f }], oldest first. */
async function worldBank(indicator, source) {
  const out = new Map();
  let updated;
  for (let page = 1, pages = 1; page <= pages; page++) {
    const url = `https://api.worldbank.org/v2/country/all/indicator/${indicator}?format=json&per_page=5000&page=${page}`
      + `&date=${FIRST_YEAR}:${thisYear + 5}${source ? `&source=${source}` : ''}`;
    const [meta, rows] = JSON.parse(await get(url));
    if (!rows) throw new Error(`${indicator}: no data`);
    ({ pages } = meta);
    updated = meta.lastupdated;
    for (const r of rows) {
      if (r.value === null) continue;
      if (!out.has(r.countryiso3code)) out.set(r.countryiso3code, []);
      out.get(r.countryiso3code).push({ y: Number(r.date), v: r.value });
    }
  }
  for (const list of out.values()) list.sort((a, b) => a.y - b.y);
  return { series: out, updated };
}

/** OECD Economic Outlook, growth of real GDP: iso3 -> [{ y, v }]. */
async function oecdGrowth() {
  const url = `https://sdmx.oecd.org/public/rest/data/OECD.ECO.MAD,DSD_EO@DF_EO,/.GDPV_ANNPCT.A?startPeriod=${FIRST_YEAR}&dimensionAtObservation=AllDimensions`;
  const [first, ...lines] = (await get(url, { Accept: 'application/vnd.sdmx.data+csv' })).trim().split(/\r?\n/);
  const head = first.split(',');
  const out = new Map();
  const at = (name) => head.indexOf(name);
  for (const line of lines) {
    const c = line.split(',');
    const v = Number(c[at('OBS_VALUE')]);
    if (c[at('OBS_VALUE')] === '' || !Number.isFinite(v)) continue;
    const iso3 = c[at('REF_AREA')];
    if (!out.has(iso3)) out.set(iso3, []);
    out.get(iso3).push({ y: Number(c[at('TIME_PERIOD')]), v });
  }
  for (const list of out.values()) list.sort((a, b) => a.y - b.y);
  return out;
}

/** A point in each country for the "Show on the map" link (English Wikipedia): id -> [lat, lon]. */
async function places() {
  const out = new Map();
  for (let i = 0; i < COUNTRY_LIST.length; i += 50) {
    const batch = COUNTRY_LIST.slice(i, i + 50);
    const query = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', prop: 'coordinates', colimit: 'max', titles: batch.map((c) => c.title).join('|') });
    const json = JSON.parse(await get(`https://en.wikipedia.org/w/api.php?${query}`));
    const to = new Map([...(json.query.normalized ?? []), ...(json.query.redirects ?? [])].map((r) => [r.from, r.to]));
    const byTitle = new Map(json.query.pages.map((p) => [p.title, p.coordinates?.[0]]));
    for (const c of batch) {
      const at = byTitle.get(to.get(c.title) ?? c.title);
      if (at) out.set(c.id, [round(at.lat, 2), round(at.lon, 2)]);
    }
  }
  return out;
}
/** The zoom that shows a country of this area (km²) with its neighbours. */
const zoomFor = (km2) => round(Math.min(8, Math.max(2.4, 14.3 - Math.log2(Math.sqrt(km2)))), 1);

const round = (v, digits) => Number(v.toFixed(digits));
const [at, area, population, perHead, inflation, unemployment, growth, prospects, oecd] = [
  await places(), await worldBank('AG.SRF.TOTL.K2'),
  await worldBank('SP.POP.TOTL'), await worldBank('NY.GDP.PCAP.CD'), await worldBank('FP.CPI.TOTL.ZG'),
  await worldBank('SL.UEM.TOTL.ZS'), await worldBank('NY.GDP.MKTP.KD.ZG'), await worldBank('NYGDPMKTPKDZ', 27),
  await oecdGrowth(),
];

// Not in the World Bank data.
const AREAS = { taiwan: 36197, 'vatican-city': 0.5 };
// Their Wikipedia articles give no coordinates.
const PLACES = { 'dr-congo': [-2.9, 23.7], kazakhstan: [48, 67], mongolia: [46.8, 103.1] };
const countries = {};
for (const { id, iso3 } of COUNTRY_LIST) {
  const last = (data, digits) => {
    const p = data.series.get(iso3)?.at(-1);
    return p && { v: round(p.v, digits), y: p.y };
  };
  const entry = {
    at: (at.has(id) || PLACES[id]) && [...(at.get(id) ?? PLACES[id]), zoomFor(last(area, 1)?.v ?? AREAS[id])],
    population: last(population, 0), gdpPerHead: last(perHead, 0),
    inflation: last(inflation, 1), unemployment: last(unemployment, 1),
  };
  let points = oecd.get(iso3);
  let from = 'oecd';
  if (!points || points.at(-1).y < thisYear) {
    from = 'worldbank';
    const past = growth.series.get(iso3) ?? [];
    const lastPast = past.at(-1)?.y ?? 0;
    points = [...past, ...(prospects.series.get(iso3) ?? []).filter((p) => p.y > lastPast)];
  }
  if (points.length >= 3) {
    entry.growth = { from, points: points.map((p) => ({ y: p.y, v: round(p.v, 1), ...(p.y >= firstForecast && { f: 1 }) })) };
  }
  for (const k of Object.keys(entry)) if (!entry[k]) delete entry[k];
  countries[id] = entry;
}

const out = {
  made: today,
  sources: {
    worldbank: { title: 'World Bank: World Development Indicators and Global Economic Prospects', url: 'https://data.worldbank.org/', licence: 'CC BY 4.0', updated: population.updated, forecast: prospects.updated },
    oecd: { title: 'OECD Economic Outlook', url: 'https://data-explorer.oecd.org/', licence: 'CC BY 4.0', read: today },
  },
  countries,
};
writeFileSync(`${root}public/briefings/figures.json`, `${JSON.stringify(out)}\n`);
const without = (key) => COUNTRY_LIST.filter((c) => !countries[c.id][key]).map((c) => c.id).join(' ');
console.log(`figures.json: ${COUNTRY_LIST.length} countries`);
for (const key of ['at', 'population', 'gdpPerHead', 'inflation', 'unemployment', 'growth']) console.log(`no ${key}: ${without(key) || '-'}`);
console.log('no forecast:', COUNTRY_LIST.filter((c) => !countries[c.id].growth?.points.some((p) => p.f)).map((c) => c.id).join(' '));
