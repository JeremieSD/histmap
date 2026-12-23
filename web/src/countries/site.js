// The pages of the Countries tab: their addresses and what is on them. The build (scripts/pages/) writes one HTML file for each.
import { COUNTRIES, countryOf } from '../era-styles/countries.js';
import { compareRows, readQuery } from './compare.js';
import { compareView } from './compare-view.js';
import { forecastsView } from './forecasts-view.js';
import { groupView, groupsView } from './groups-view.js';
import { countryPageId } from './ids.js';
import { linksFrom, rootOf } from './links.js';
import { findCountries, isoDay } from './model.js';
import { stateView, statesView } from './states-view.js';
import { countryView, homeView, listView } from './view.js';

/** Page id -> local name and colour on the "today" map. */
const onMap = new Map();
for (const name of Object.keys(COUNTRIES)) {
  const id = countryPageId(name);
  if (id && !COUNTRIES[name].parent) onMap.set(id, countryOf(name));
}
/** The colour of a country on the "today" map. */
export const colourOf = (id) => onMap.get(id)?.colour;
const newest = (days) => days.sort().at(-1);
/** The start of a text for a search result or a link preview: whole sentences or whole words, 300 letters at most. */
export const brief = (text, most = 300) => {
  if (text.length <= most) return text;
  const cut = text.slice(0, most);
  const end = cut.lastIndexOf('. ');
  return end > most / 2 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))} …`;
};

/** The addresses of all pages. `get(path)` = a file of public/briefings/. */
export const routesOf = (get) => ['countries', 'compare', 'groups', 'forecasts', 'states', ...get('index.json').map((e) => `country/${e.id}`), ...get('groups/index.json').map((g) => `group/${g.id}`), ...get('states/index.json').map((s) => `state/${s.id}`)];

const PAGES = {
  countries({ get, links, today }) {
    const entries = get('index.json');
    return {
      title: 'Countries today', description: `The current situation, the history, the outlook and the political parties of ${entries.length} countries, with sources.`,
      image: 'countries', view: 'home', body: homeView({ entries, links }, today), written: newest(entries.map((e) => get(`pages/${e.id}.json`).asOf)),
    };
  },
  country({ get, links, today, id }) {
    const page = get(`pages/${id}.json`);
    const figures = get('figures.json');
    const own = figures.countries[id] ?? {};
    return {
      title: `${page.name}: situation, history, outlook and parties`, description: brief(page.summary), image: id, view: 'country', written: page.asOf,
      body: countryView({
        page, history: get(`history/${id}.json`), figures: own, figureSources: figures.sources, long: get('long-term.json'), local: onMap.get(id)?.local, colour: onMap.get(id)?.colour,
        at: own.at, groups: get('groups/index.json'), claims: get('forecasts.json').items.filter((f) => f.country === id), links,
      }, today),
    };
  },
  compare({ get, links }) {
    const data = { index: get('index.json'), figures: get('figures.json'), long: get('long-term.json'), world: get('world.json') };
    const rows = compareRows(data);
    return {
      title: 'Compare countries', description: 'A world map and a table of 197 countries: population, births, age, economy, AI, deaths in conflict and the next vote. Put up to four countries side by side.',
      image: 'compare', view: 'compare', body: compareView(readQuery('', rows, []), rows, data, links), written: newest([data.figures.made, data.long.made]),
    };
  },
  groups({ get, links }) {
    const entries = get('index.json');
    const pages = entries.map((e) => get(`pages/${e.id}.json`));
    return {
      title: 'Armed groups', description: 'Rebels, jihadists, militias and large gangs in all countries: who they are, what they want and what they do now, with sources.',
      image: 'groups', view: 'groups', body: groupsView({ groups: get('groups/index.json'), pages, entries, links }), written: newest(pages.map((p) => p.asOf)),
    };
  },
  group({ get, links, today, id }) {
    const group = get(`groups/${id}.json`);
    return {
      title: `${group.name}${group.short && group.short !== group.name ? ` (${group.short})` : ''}: what it wants and where it stands`, description: brief(group.summary), image: 'groups', view: 'group', written: group.asOf,
      body: groupView({ group, groups: get('groups/index.json'), pages: group.on.map(([c]) => get(`pages/${c}.json`)), world: get('world.json'), links }, today),
    };
  },
  states({ get, links }) {
    const entries = get('states/index.json');
    return {
      title: 'Old states', description: `${entries.length} kingdoms, empires and colonies of the past: how each one began and ended, a map of its land, and the countries that are there now.`,
      image: 'states', view: 'states', body: statesView({ entries, links }), written: newest(entries.map((e) => e.asOf)),
    };
  },
  state({ get, links, id }) {
    const state = get(`states/${id}.json`);
    const nameOf = (country) => get('index.json').find((e) => e.id === country).name;
    return {
      title: `${state.name} (${state.when}): how it began and ended`, description: brief(state.summary), image: 'states', view: 'state', written: state.asOf,
      body: stateView({ state, nameOf, links }),
    };
  },
  forecasts({ get, links, today }) {
    const forecasts = get('forecasts.json');
    return {
      title: 'Forecasts and what became of them', description: `${forecasts.items.length.toLocaleString('en')} forecasts for 197 countries, each with a percentage and a day on which it is tested, and how many of them came true.`,
      image: 'forecasts', view: 'forecasts', body: forecastsView({ forecasts, entries: get('index.json'), links }, today), written: newest(forecasts.items.map((f) => f.result?.on ?? f.said)),
    };
  },
};

/** One page: { title, description, image, view, body, list, written: the day of its newest text }. Null for an address without a page. */
export function render(route, get, today = isoDay()) {
  const [kind, id] = route.split('/');
  if (!Object.hasOwn(PAGES, kind) || !routesOf(get).includes(route)) return null;
  const links = linksFrom(rootOf(route));
  return { ...PAGES[kind]({ get, links, today, id }), list: listView(findCountries(get('index.json'), ''), kind === 'country' ? id : null, true, links) };
}
