// The Countries tab in the browser. The build made the page (site.js); here are the search, the pointer on the charts, the parts
// that depend on the day, and the page "Compare". It loads no map code.
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/400-italic.css';
import '@fontsource/eb-garamond/600.css';
import { watchCharts } from './chart-pointer.js';
import { setClock } from './clock.js';
import { linksFrom, rootOf } from './links.js';
import { findCountries } from './model.js';
import { listView } from './view.js';

const $ = (id) => document.getElementById(id);
const VIEW_KEY = 'histmap:view'; // main.js of the map keeps its last hash there
const { route } = document.body.dataset;
const links = linksFrom(rootOf(route));
const list = $('list');
const find = $('find');

const loads = new Map();
/** A file of public/briefings/, one load for each; a failed load is tried again. */
function load(path) {
  if (!loads.has(path)) {
    loads.set(path, fetch(new URL(`${links.root}briefings/${path}`, document.baseURI)).then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }).catch((e) => { loads.delete(path); throw e; }));
  }
  return loads.get(path);
}

// Links from before each country had its own address: countries.html#poland.
if (route === 'countries' && location.hash) {
  const id = decodeURIComponent(location.hash.slice(1));
  if ([...list.querySelectorAll('a')].some((a) => a.getAttribute('href') === links.country(id))) location.replace(links.country(id));
}

/** The list for the search: the countries with their leaders, parties and groups, the groups that have a page, and the old states. */
async function entries() {
  const [countries, groups, states] = await Promise.all([load('index.json'), load('groups/index.json').catch(() => []), load('states/index.json').catch(() => [])]);
  return [...countries, ...groups.map((g) => ({ id: null, name: g.name, find: g.short ? [g.short] : [], href: links.group(g.id), what: 'Armed group' })),
    ...states.map((s) => ({ id: null, name: s.name, find: s.find, href: links.state(s.id), what: s.when }))];
}
const full = list.innerHTML; // the list by region, from the build
const id = route.startsWith('country/') ? route.split('/')[1] : null;
let asked = 0;
async function search() {
  const turn = (asked += 1);
  const query = find.value.trim();
  $('index').classList.toggle('searching', Boolean(query));
  if (!query) { list.innerHTML = full; $('found').textContent = ''; return; }
  try {
    const hits = findCountries(await entries(), query);
    if (turn !== asked) return; // a newer search runs
    list.innerHTML = listView(hits.map((x) => (x.entry.what ? { ...x, via: x.entry.what } : x)), id, false, links);
    $('found').textContent = `${hits.length || 'No'} ${hits.length === 1 ? 'result' : 'results'}`;
  } catch {
    $('found').textContent = 'The search does not work now. Check the connection.';
  }
}
find.addEventListener('focus', () => { entries().catch(() => {}); }, { once: true });
find.addEventListener('input', search);
find.addEventListener('keydown', async (e) => {
  if (e.key !== 'Enter' || !find.value.trim()) return;
  await search();
  list.querySelector('a')?.click();
});
if (find.value.trim()) search(); // a reader can type before this script is there

try {
  const view = sessionStorage.getItem(VIEW_KEY);
  if (view?.startsWith('#')) $('tab-map').href = `${links.root}${view}`;
} catch { /* no storage: the tab opens the map at its start view */ }

setClock($('page'));
watchCharts($('page'));
// The list shows the country of the page, without a move of the page itself.
const current = list.querySelector('[aria-current]');
if (current) $('index').scrollTop = current.offsetTop - $('index').clientHeight / 2;

if (route === 'compare') {
  import('./compare-page.js').then(({ startCompare }) => startCompare(load, links)).catch(() => {
    $('caption').textContent = 'The numbers did not load, so the map does not change. Check the connection and load the page again.';
  });
}
