// The numbers of the page "Compare": what they are, their classes on the map, places and order. No DOM.
import { compact, minus, number } from './format.js';
import { formatDate, lastDay } from './model.js';

export const MOST = 4; // countries side by side
const percent = (v) => `${minus(v)}%`;
const signed = (v) => (v > 0 ? `+${v}%` : percent(v));
const dollars = (v) => `$${number.format(Math.round(v))}`;
const change = (year) => (f, l, now) => l?.population && { v: Math.round((l.population.at[year] / l.population.at[now] - 1) * 100) };
const growthOf = (f, year) => f.growth?.points.find((p) => p.y === year);

/** One number of each country. `breaks` = where a new class of the map begins; `middle` = the class without a direction, for
 *  numbers that rise or fall; `of(figures, long, now)` = { v, y: the year, if the numbers are of different years }. */
export const METRICS = {
  population: { name: 'Population', about: 'People who live there', breaks: [5e6, 2e7, 5e7, 2e8], format: compact, of: (f, l, now) => f.population ?? (l?.population && { v: l.population.at[now], y: now }) },
  fertility: { name: 'Children per woman', about: 'Fertility rate (TFR); at 2.1 a population stays stable without migration', breaks: [1.5, 2.1, 3, 4.5], format: (v) => v.toFixed(1), of: (f, l, now) => l?.fertility && { v: l.fertility.at[now] } },
  age: { name: 'Median age', about: 'Half of the people are younger, half are older', breaks: [20, 28, 35, 42], format: String, of: (f, l, now) => l?.age && { v: l.age[now] } },
  old: { name: 'Aged 65 or more', about: 'Part of the population that is 65 or older', breaks: [5, 10, 15, 20], format: percent, of: (f, l, now) => l?.old && { v: l.old[now] } },
  'to-2050': { name: 'Population to 2050', about: 'Change from now to 2050 in the medium projection of the UN', breaks: [-15, -5, 5, 25, 60], middle: 2, format: signed, of: change(2050) },
  'to-2100': { name: 'Population to 2100', about: 'Change from now to 2100 in the medium projection of the UN', breaks: [-50, -10, 10, 100, 200], middle: 2, format: signed, of: change(2100) },
  gdp: { name: 'GDP per person', about: 'In US dollars at the exchange rate; prices differ between countries', breaks: [2000, 6000, 15000, 40000], format: dollars, of: (f) => f.gdpPerHead },
  growth: { name: 'Economic growth', about: 'Forecast of the change of real GDP', breaks: [-0.5, 0.5, 2, 5], middle: 1, format: signed, of: (f, l, now) => growthOf(f, now) && { v: growthOf(f, now).v } },
  inflation: { name: 'Inflation', about: 'Rise of consumer prices in a year', breaks: [2, 4, 8, 20], format: percent, of: (f) => f.inflation },
  unemployment: { name: 'Unemployment', about: 'Part of the workforce that looks for work and has none. Where most people live from small farms or odd jobs, it says little', breaks: [3, 5, 8, 15], format: percent, of: (f) => f.unemployment },
  ai: { name: 'Use generative AI', about: 'Part of the people aged 15 to 64 who use it, an estimate', breaks: [10, 20, 30, 40], format: percent, of: (f, l) => l?.ai && { v: l.ai.v } },
  exposed: { name: 'Jobs that AI can change', about: 'Part of all jobs with tasks that generative AI can do, an estimate', breaks: [10, 20, 25, 30], format: percent, of: (f, l) => l?.exposed && { v: l.exposed.v, y: l.exposed.y } },
  // The file has only the countries where the count is not 0.
  deaths: { name: 'Deaths in armed conflict', about: 'People killed on its territory, a careful minimum', breaks: [1, 100, 1000, 10000], least: 'None counted', format: (v) => number.format(v), of: (f, l, now) => ({ v: l?.deaths?.[now - 1] ?? 0 }) },
  vote: { name: 'Next national vote', about: 'The date, or the last date that the law allows', format: String, soon: true },
};
export const METRIC_GROUPS = {
  People: ['population', 'fertility', 'age', 'old', 'to-2050', 'to-2100'],
  Economy: ['population', 'gdp', 'growth', 'inflation', 'unemployment'],
  'AI and work': ['population', 'ai', 'exposed', 'unemployment', 'gdp'],
  'Conflict and politics': ['population', 'deaths', 'vote'],
};
/** The group that shows a number: the first one (the population is in each, for the size). */
export const groupOf = (by) => Object.keys(METRIC_GROUPS).find((g) => METRIC_GROUPS[g].includes(by));
export const START = 'fertility';

/** All countries with their numbers: [{ id, name, region, next, values: { metric: { v, y, text } } }]. */
export function compareRows({ index, figures, long }) {
  return index.map(({ id, name, region, next }) => {
    const f = figures.countries[id] ?? {};
    const values = {};
    for (const [by, m] of Object.entries(METRICS)) {
      if (m.soon) {
        // The time of the date decides the order.
        if (next) values[by] = { v: Date.parse(lastDay(next.date)), year: Number(next.date.slice(0, 4)), text: `${next.by ? 'by ' : ''}${formatDate(next.date)}` };
        continue;
      }
      const got = m.of(f, long.countries[id], long.now);
      if (got && Number.isFinite(got.v)) values[by] = { v: got.v, y: got.y, text: m.format(got.v) };
    }
    return { id, name, region, next, values };
  });
}

/** The class of a country on the map: 'none' (no number), 's0' to 's4' from low to high, or 'b2 b1 mid a1 a2 a3' round the middle. */
export function classOf(by, value, now) {
  if (!value) return 'none';
  const m = METRICS[by];
  if (m.soon) return `s${Math.min(4, Math.max(1, 4 - (value.year - now - 1)))}`;
  const at = m.breaks.filter((b) => value.v >= b).length;
  if (m.middle === undefined) return `s${at}`;
  return at === m.middle ? 'mid' : at < m.middle ? `b${m.middle - at}` : `a${at - m.middle}`;
}

/** The key of the map: [[class, label]]. */
export function legendOf(by, now) {
  const m = METRICS[by];
  if (m.soon) return [['s4', `${now + 1} or sooner`], ['s3', String(now + 2)], ['s2', String(now + 3)], ['s1', `${now + 4} or later`], ['none', 'No date is set']];
  const at = m.breaks.map((b) => m.format(b).replace(/\.0(?= million|$)/, ''));
  const labels = [m.least ?? `Under ${at[0]}`, ...at.slice(1).map((next, i) => `${at[i]} to ${next}`), `${at.at(-1)} or more`];
  const lowest = [m.breaks[0] - 1, ...m.breaks];
  return [...labels.map((label, i) => [classOf(by, { v: lowest[i] }, now), label]), ...(by === 'deaths' ? [] : [['none', 'No number']])];
}

/** The countries in the order of a number, those without one at the end. */
export function inOrder(rows, by, up = false) {
  return [...rows].sort((a, b) => {
    const [x, y] = [a.values[by]?.v, b.values[by]?.v];
    if (x === undefined || y === undefined) return (x === undefined) - (y === undefined) || a.name.localeCompare(b.name);
    return (up ? x - y : y - x) || a.name.localeCompare(b.name);
  });
}
/** The place of a country, from the highest number (1); equal numbers have the same place. */
export function placeOf(rows, by, id) {
  const own = rows.find((r) => r.id === id)?.values[by];
  if (!own) return null;
  const list = rows.filter((r) => r.values[by]);
  return { place: 1 + list.filter((r) => r.values[by].v > own.v).length, of: list.length };
}
/** The number of the country in the middle. */
export function middleOf(rows, by) {
  const list = inOrder(rows.filter((r) => r.values[by]), by);
  return list.length ? list[list.length >> 1].values[by] : null;
}
/** The year that most numbers have: only the others show their year. */
export function usualYear(rows, by) {
  const count = new Map();
  for (const r of rows) if (r.values[by]?.y) count.set(r.values[by].y, (count.get(r.values[by].y) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** "?by=age&region=Europe&with=poland,germany&order=up" -> the state of the page; what is not known is left out. */
export function readQuery(search, rows, regions) {
  const q = new URLSearchParams(search);
  const chosen = (q.get('with') ?? '').split(',').filter((id, i, list) => list.indexOf(id) === i && rows.some((r) => r.id === id)).slice(0, MOST);
  return {
    by: Object.hasOwn(METRICS, q.get('by') ?? '') ? q.get('by') : START,
    region: regions.includes(q.get('region')) ? q.get('region') : '',
    up: q.get('order') === 'up',
    slots: [...chosen, ...Array(MOST - chosen.length).fill(null)], // the place of a country is its colour
  };
}
/** The state without what is normal, for the address. */
export const queryOf = ({ by, region, up, slots }) => ({ by: by === START ? '' : by, region, order: up ? 'up' : '', with: slots.filter(Boolean) });
