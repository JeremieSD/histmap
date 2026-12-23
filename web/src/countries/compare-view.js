// The page "Compare": a world map coloured by one number, some countries side by side, and a table of all. HTML text: the build
// makes the start state, compare-page.js the others.
import { lineChart } from './charts.js';
import { METRICS, METRIC_GROUPS, MOST, classOf, groupOf, inOrder, legendOf, middleOf, placeOf, usualYear } from './compare.js';
import { outLink } from './format.js';
import { all, h } from './html.js';
import { worldMap } from './world-map.js';

const EXAMPLES = [['japan', 'south-korea'], ['nigeria', 'ethiopia', 'dr-congo'], ['france', 'germany', 'united-kingdom', 'italy'], ['india', 'china']];
const nameOf = (rows, id) => rows.find((r) => r.id === id).name;
const listed = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

export const legendView = (by, now) => h('ul', { class: 'legend' }, legendOf(by, now).map(([colour, label]) => h('li', {}, h('span', { class: `box ${colour}`, 'aria-hidden': 'true' }), label)));

/** What a pointer on a country shows: its number and its place among all countries. */
export function tipView(rows, by, id) {
  const row = rows.find((r) => r.id === id);
  const own = row.values[by];
  const { place, of } = placeOf(rows, by, id) ?? {};
  const ranked = own && by !== 'vote' && !(by === 'deaths' && !own.v);
  return all(
    h('b', {}, row.name), ' ', own ? own.text : 'no number', own && by === 'vote' && `: ${row.next.what}`,
    own?.y && own.y !== usualYear(rows, by) && ` (${own.y})`, ranked && h('span', {}, `${place} of ${of}`),
  );
}

/** Where a number comes from. */
function sourcesOf(by, { figures, long }) {
  const { worldbank, oecd } = figures.sources;
  const { un, microsoft, ilo, ucdp } = long.sources;
  return { population: [worldbank], gdp: [worldbank], growth: [oecd, worldbank], inflation: [worldbank], unemployment: [worldbank], ai: [microsoft], exposed: [ilo], deaths: [ucdp], vote: [] }[by] ?? [un];
}
export function captionView(by, rows, data) {
  const m = METRICS[by];
  const { now } = data.long;
  const year = usualYear(rows, by) ?? { deaths: now - 1, fertility: now, age: now, old: now, growth: now }[by];
  const sources = sourcesOf(by, data);
  return all(
    h('strong', {}, m.name, year && ` ${year}`), ` ${m.about}.`,
    sources.length > 0 && h('span', { class: 'credit' }, ' Data: ', sources.map((s, i) => [i > 0 && '; ', outLink(s.url, s.title), `, ${s.licence}`]), '.'),
  );
}
export function mapLabel(by, rows) {
  if (METRICS[by].soon) return 'World map of the next national votes. The table below has all dates.';
  const list = inOrder(rows.filter((r) => r.values[by]), by);
  const say = (r) => `${r.name} ${r.values[by].text}`;
  return `World map, ${METRICS[by].name}. Highest: ${list.slice(0, 3).map(say).join(', ')}. Lowest: ${list.slice(-3).reverse().map(say).join(', ')}. The table below has all countries.`;
}

const older = (own, year) => own?.y && own.y !== year && h('small', {}, ` ${own.y}`);

/** All countries, in the order of the number of the map. */
export function tableView({ by, region, up, slots }, rows, now, links) {
  const columns = METRIC_GROUPS[groupOf(by)];
  const full = !slots.includes(null);
  const years = Object.fromEntries(columns.map((c) => [c, usualYear(rows, c)]));
  const chosen = (c) => (c === by ? 'by' : null);
  return h(
    'table', {},
    h('thead', {}, h('tr', {},
      h('th', { scope: 'col' }, 'Country'),
      columns.map((c) => h('th', { scope: 'col', class: chosen(c), 'aria-sort': c === by ? (up ? 'ascending' : 'descending') : null }, h('button', { type: 'button', 'data-by': c }, METRICS[c].name))))),
    h('tbody', {}, inOrder(region ? rows.filter((r) => r.region === region) : rows, by, up).map((r) => h('tr', {},
      h('th', { scope: 'row' },
        h('label', {}, h('input', { type: 'checkbox', autocomplete: 'off', 'data-pick': r.id, checked: slots.includes(r.id), disabled: full && !slots.includes(r.id), 'aria-label': `${r.name} side by side` })),
        h('a', { href: links.country(r.id) }, r.name)),
      columns.map((c) => h('td', { class: chosen(c) },
        r.values[c]?.text ?? h('span', { 'aria-label': 'no number' }, '–'), older(r.values[c], years[c]),
        c === by && h('span', { class: `box ${classOf(c, r.values[c], now)}`, 'aria-hidden': 'true' })))))),
  );
}

const WORDS = {
  'In short': (p) => p.summary,
  System: (p) => p.system,
  Leaders: (p) => p.leaders.map((l) => h('div', {}, h('i', {}, l.role), ` ${l.name}${l.party ? ` (${l.party})` : ''}`)),
  'In government': (p) => p.parties.filter((x) => x.role === 'government').map((x) => x.name).join(', ') || 'No party',
};

/** The chosen countries: two charts, all numbers, and what their pages say. `pages` = { id: pages/<id>.json }. */
export function sideView({ slots }, rows, { long }, pages, links) {
  const chosen = slots.map((id, slot) => id && { id, slot, row: rows.find((r) => r.id === id), own: long.countries[id] }).filter(Boolean);
  const add = chosen.length < MOST && h('input', { id: 'add', type: 'text', list: 'all-countries', placeholder: 'Add a country', 'aria-label': 'Add a country side by side', autocomplete: 'off' });
  if (!chosen.length) {
    return all(
      h('p', {}, 'Choose up to four countries on the map or in the table, or write a name.'),
      add,
      h('p', { class: 'examples' }, 'For example: ', EXAMPLES.map((ids, i) => [i > 0 && '; ', h('a', { href: links.compare({ with: ids }) }, listed(ids.map((id) => nameOf(rows, id))))]), '.'),
    );
  }
  const drawn = chosen.filter((c) => c.own?.population); // Vatican City has no projection
  const at = long.years.findLastIndex((y) => y <= long.now);
  const lines = (values) => drawn.map((c) => ({ name: c.row.name, slot: c.slot, values: values(c.own) }));
  return all(
    h('div', { class: 'picked' },
      h('ul', {}, chosen.map((c) => h('li', { style: `--line: var(--series-${c.slot + 1})` }, h('span', { class: 'key-line', 'aria-hidden': 'true' }), h('a', { href: links.country(c.id) }, c.row.name), h('button', { type: 'button', 'data-drop': c.id, 'aria-label': `Remove ${c.row.name}` }, '×')))),
      add),
    drawn.length > 0 && h('div', { class: 'lines' },
      lineChart({ title: `Population, ${long.years[at]} = 100`, note: 'The shaded part is a projection', years: long.years, now: long.now, series: lines((l) => l.population.line.map((v) => (v / l.population.line[at]) * 100)), format: (v) => String(Math.round(v)) }),
      lineChart({ title: 'Children per woman', note: 'At 2.1 the population stays stable', years: long.years, now: long.now, series: lines((l) => l.fertility.line), format: (v, axis) => (axis ? String(v) : v.toFixed(1)), mark: { v: 2.1, text: '2.1' } })),
    h('div', { class: 'table side', tabindex: '0', role: 'group', 'aria-label': 'Numbers side by side' }, h('table', {},
      h('thead', {}, h('tr', {}, h('td', {}), chosen.map((c) => h('th', { scope: 'col' }, c.row.name)), h('th', { scope: 'col', class: 'middle' }, 'Middle of all countries'))),
      h('tbody', {},
        Object.keys(METRICS).map((by) => h('tr', {},
          h('th', { scope: 'row' }, METRICS[by].name),
          chosen.map(({ row }) => h('td', {}, row.values[by]?.text ?? '–', older(row.values[by], usualYear(rows, by)))),
          h('td', { class: 'middle' }, METRICS[by].soon ? null : middleOf(rows, by)?.text))),
        Object.entries(WORDS).map(([name, say]) => h('tr', { class: 'words' }, h('th', { scope: 'row' }, name), chosen.map((c) => h('td', {}, pages[c.id] ? say(pages[c.id]) : '…')), h('td', { class: 'middle' })))))),
  );
}

/** The whole page. `data` = { index, figures, long, world }. */
export function compareView(state, rows, data, links) {
  const { by, region, slots } = state;
  const { world, long } = data;
  return h(
    'article', { class: 'compare' },
    h('h1', {}, 'Compare countries'),
    h('form', { class: 'controls', autocomplete: 'off' },
      h('label', {}, h('span', {}, 'Colour by'), h('select', { id: 'by' }, Object.keys(METRIC_GROUPS).map((name) => h('optgroup', { label: name }, METRIC_GROUPS[name].filter((m) => groupOf(m) === name).map((m) => h('option', { value: m, selected: m === by }, METRICS[m].name)))))),
      h('label', {}, h('span', {}, 'Region'), h('select', { id: 'region' }, h('option', { value: '' }, 'The world'), Object.keys(world.views).sort().map((r) => h('option', { value: r, selected: r === region }, r))))),
    h('figure', { class: 'map' },
      worldMap({ world, view: world.views[region], classOf: (id) => classOf(by, rows.find((r) => r.id === id)?.values[by], long.now), label: mapLabel(by, rows), chosen: slots.map((id, i) => id && [id, `slot${i + 1}`]).filter(Boolean) }),
      h('div', { id: 'tip', hidden: true }),
      h('div', { id: 'legend' }, legendView(by, long.now)),
      h('figcaption', { id: 'caption' }, captionView(by, rows, data))),
    h('section', { 'aria-labelledby': 'side-by-side' }, h('h2', { id: 'side-by-side' }, 'Side by side'), h('div', { id: 'side' }, sideView(state, rows, data, {}, links))),
    h('datalist', { id: 'all-countries' }, rows.map((r) => h('option', { value: r.name }))),
    h('section', { 'aria-labelledby': 'all' },
      h('h2', { id: 'all' }, 'All countries'),
      h('p', { class: 'meta' }, 'The name of a column sorts the table and colours the map. The box before a country puts it side by side.'),
      h('div', { class: 'table every', id: 'rows' }, tableView(state, rows, long.now, links))),
    h('p', { class: 'about' }, 'The numbers come from international organisations, which count or estimate in the same way for all countries. In some countries they are weak. A small year beside a number shows that it is of another year than most.'),
  );
}
