// The page of an old state, and the list of all old states. HTML text (html.js). scripts/old-states/ makes the data.
import { aboutOld, number, outLink, sourceList } from './format.js';
import { h } from './html.js';
import { axisEnd, formatDate, yearName } from './model.js';

const listed = (parts) => parts.map((p, i) => [i > 0 && (i === parts.length - 1 ? ' and ' : ', '), p]);
const startOf = (e) => e.years[0];

/** All old states by region, the oldest first. `entries` = states/index.json. */
export function statesView({ entries, links }) {
  const regions = [...new Set(entries.map((e) => e.region))];
  return h(
    'article', { class: 'old-states' },
    h('h1', {}, 'Old states'),
    h('p', { class: 'summary' }, `${number.format(entries.length)} kingdoms, empires, city-states and colonies of the past: how each one began, how large it became, how it ended, and which countries are on its land now.`),
    h('p', {}, 'Or go to ', h('a', { href: links.map() }, 'the map'), ', choose a year, and click on the name of a state.'),
    h('nav', { class: 'parts', 'aria-label': 'Regions' }, regions.map((r, i) => h('a', { href: `#region-${i + 1}` }, r))),
    regions.map((region, i) => h(
      'section', { 'aria-labelledby': `region-${i + 1}` },
      h('h2', { id: `region-${i + 1}` }, region),
      h('ul', { class: 'eras' }, entries.filter((e) => e.region === region).sort((a, b) => startOf(a) - startOf(b) || a.name.localeCompare(b.name))
        .map((e) => h('li', {}, h('a', { href: links.state(e.id) }, e.name), h('span', { class: 'dates' }, e.when)))),
    )),
    aboutOld(),
  );
}

/** The land of the state in one year with the borders of today as thin broken lines in it, and its neighbours with their names. */
function stateMap({ name, map, today }, links) {
  const { year, own, land, states, today: borders, labels, at } = map;
  const [lat, lon, z] = at;
  const inside = Object.values(today ?? {}).flat().length > 1; // in one country of today there are no lines
  return h(
    'figure', { class: 'old-map' },
    h('svg', { viewBox: '0 0 480 360', role: 'img', 'aria-label': `The land of ${name} in ${yearName(year)}${states.length > 1 ? `, with ${states.length - 1} neighbours` : ''}` },
      land && h('path', { class: 'land', d: land }),
      states.map(([label, colour, d]) => h('path', { class: 'state', fill: colour, d }, h('title', {}, label))),
      h('path', { class: 'outline', d: own }),
      inside && [h('clipPath', { id: 'its-land' }, h('path', { d: own })), h('path', { class: 'now', d: borders, 'clip-path': 'url(#its-land)' })],
      h('g', { class: 'names', 'aria-hidden': 'true' }, labels.map(([text, x, y, size, isOwn]) => h('text', { x, y, 'font-size': size, 'text-anchor': 'middle', class: isOwn ? 'it' : null }, text)))),
    h('figcaption', {},
      h('strong', {}, `Borders of ${yearName(year)}. `), inside && 'The broken lines are the borders of today. ',
      h('a', { href: links.map(`#globe=earth&lat=${lat}&lon=${lon}&z=${z}&y=${year},${year}`) }, 'Show on the map')),
  );
}

/** The countries on the land of the state now. */
function todayView({ today, map }, nameOf, links) {
  if (!today) return null;
  const say = (ids) => listed([...ids].sort((a, b) => nameOf(a).localeCompare(nameOf(b))).map((id) => h('a', { href: links.country(id, 'history') }, nameOf(id))));
  const rows = [['All or nearly all of', today.all], ['Most of', today.most], [today.all?.length || today.most?.length ? 'A part of' : map ? 'Parts of' : 'In', today.part]].filter(([, list]) => list?.length);
  if (!rows.length) return null;
  return h(
    'section', { 'aria-labelledby': 'today' },
    h('h2', { id: 'today' }, 'The same land today'),
    map && h('p', {}, `The land of ${yearName(map.year)} is now:`),
    h('dl', { class: 'facts' }, rows.map(([k, ids]) => h('div', {}, h('dt', {}, k), h('dd', {}, say(ids))))),
  );
}

const CHART = { w: 480, h: 120 };
const km2 = (v) => (v >= 1e6 ? `${Number((v / 1e6).toPrecision(2))} million km²` : `${number.format(Number(v.toPrecision(2)))} km²`);
/** The area through time. The borders of a year stay until the next border map, so the line has steps. */
function areaChart({ name, area, map }) {
  if (!map || area.length < 8) return null; // no map: the border data is wrong for this state
  const [from, to] = [area[0][0], area.at(-1)[0]];
  if (to - from < 80) return null;
  const top = axisEnd(Math.max(...area.map(([, v]) => v)));
  const x = (y) => (((y - from) / (to - from)) * CHART.w).toFixed(1);
  const y = (v) => (CHART.h - (v / top) * CHART.h).toFixed(1);
  const d = area.map(([year, v], i) => `${i ? `H${x(year)}V` : `M0 ${CHART.h}V`}${y(v)}`).join('');
  const peak = area.reduce((best, p) => (p[1] > best[1] ? p : best));
  return h(
    'figure', { class: 'area' },
    h('figcaption', {}, h('strong', {}, 'The size of its land'), ` About ${km2(peak[1])} at most, in ${yearName(peak[0])}.`),
    h('svg', { viewBox: `-1 -18 ${CHART.w + 2} ${CHART.h + 42}`, role: 'img', 'aria-label': `The area of ${name}: ${km2(area[0][1])} in ${yearName(from)}, ${km2(peak[1])} in ${yearName(peak[0])}, ${km2(area.at(-1)[1])} in ${yearName(to)}` },
      [0, top].map((v) => h('line', { class: 'grid', x1: 0, x2: CHART.w, y1: y(v), y2: y(v) })),
      h('path', { d: `${d}V${CHART.h}Z` }),
      h('text', { class: 'tick', x: 0, y: -5 }, km2(top)),
      h('text', { class: 'tick', x: 0, y: CHART.h + 17 }, yearName(from)),
      h('text', { class: 'tick', x: CHART.w, y: CHART.h + 17, 'text-anchor': 'end' }, yearName(to))),
  );
}

const PARTS = { began: 'How it began', height: 'At its height', ended: 'How it ended', left: 'What it left' };

/** One old state. `state` = states/<id>.json; `nameOf` gives the name of a country page. */
export function stateView({ state, nameOf, links }) {
  const address = (to) => (to.startsWith('state/') ? links.state(to.slice(6)) : links.country(to.slice(8), 'history'));
  const chain = (list) => listed(list.map(([name, to]) => (to ? h('a', { href: address(to) }, name) : name)));
  const around = [['Before it', state.before], ['After it', state.after]].filter(([, list]) => list.length);
  return h(
    'article', { class: 'old-state' },
    h('p', { class: 'back' }, h('a', { href: links.states }, 'All old states')),
    h('h1', {}, state.name),
    h('p', { class: 'when' }, state.when),
    h('p', { class: 'summary' }, state.summary),
    state.map && stateMap(state, links),
    h('dl', { class: 'facts' }, [...state.facts, ...around.map(([k, list]) => [k, chain(list)])].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
    Object.entries(PARTS).map(([part, title]) => h('section', { 'aria-labelledby': part }, h('h2', { id: part }, title), h('p', {}, state.parts[part]))),
    areaChart(state),
    todayView(state, nameOf, links),
    h('section', { class: 'sources', 'aria-labelledby': 'sources' },
      h('h2', { id: 'sources' }, 'Sources'), sourceList(state.sources),
      (state.map || state.area.length > 0) && h('p', { class: 'credit' }, 'Old borders are approximate and can be wrong. Border data: ',
        outLink('https://github.com/Seshat-Global-History-Databank/cliopatria', 'Cliopatria'), ', CC BY 4.0, ',
        outLink('https://github.com/aourednik/historical-basemaps', 'Historical Basemaps'), ', GPL-3.0, and Natural Earth.'),
      h('p', { class: 'written' }, `Written on ${formatDate(state.asOf)}.`), aboutOld()),
  );
}
