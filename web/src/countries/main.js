// The Countries tab (countries.html): the list on the left, one country on the right; the hash is the country.
// It loads no map code. The texts are static files in public/briefings/ (scripts/briefings/).
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/400-italic.css';
import '@fontsource/eb-garamond/600.css';
import { COUNTRIES, countryOf } from '../era-styles/countries.js';
import { countryPageId } from './ids.js';
import { findCountries } from './model.js';
import { countryView, errorView, homeView, listView } from './view.js';

const $ = (id) => document.getElementById(id);
const VIEW_KEY = 'histmap:view'; // main.js of the map keeps its last hash there
const load = async (path) => {
  const res = await fetch(new URL(`./briefings/${path}`, document.baseURI));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};
const loads = new Map();
/** One load for each file; a failed load is tried again. */
const once = (path) => {
  if (!loads.has(path)) loads.set(path, load(path).catch((e) => { loads.delete(path); throw e; }));
  return loads.get(path);
};

/** page id -> local name and colour of the "today" map. */
const onMap = new Map();
for (const name of Object.keys(COUNTRIES)) {
  const id = countryPageId(name);
  if (id && !COUNTRIES[name].parent) onMap.set(id, countryOf(name));
}

let entries = [];
const currentId = () => decodeURIComponent(location.hash.slice(1));
const find = $('find');

function showList() {
  const hits = findCountries(entries, find.value);
  const grouped = !find.value.trim();
  $('list').replaceChildren(listView(hits, currentId(), grouped));
  $('index').classList.toggle('searching', !grouped);
  $('found').textContent = grouped ? '' : `${hits.length || 'No'} ${hits.length === 1 ? 'result' : 'results'}`;
}

function markCurrent() {
  for (const a of $('list').querySelectorAll('a')) {
    if (a.hash === location.hash && a.hash) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

let shown; // the id on the page, to leave the scroll position alone when nothing changes
async function showPage(first = false) {
  const id = currentId();
  if (id === shown) return;
  shown = id;
  markCurrent();
  const entry = entries.find((e) => e.id === id);
  document.body.dataset.view = entry ? 'country' : 'home';
  let view;
  if (entry) {
    try {
      const [page, history, figures, long] = await Promise.all([once(`pages/${id}.json`), once(`history/${id}.json`).catch(() => null), once('figures.json').catch(() => null), once('long-term.json').catch(() => null)]);
      const own = figures?.countries[id] ?? {};
      const at = own.at;
      view = countryView({
        page, history, figures: own, figureSources: figures?.sources, long, ...onMap.get(id),
        mapLink: at && `./#globe=earth&lat=${at[0]}&lon=${at[1]}&z=${at[2]}`,
        // u=0: only the items that have a date in these years.
        mapAt: at && ((from, to) => `./#globe=earth&lat=${at[0]}&lon=${at[1]}&z=${at[2]}&y=${from},${to}&u=0`),
      });
    } catch {
      view = errorView('The file of this country is not available now. Check the connection and open the country again.');
      if (shown === id) shown = undefined;
    }
  } else view = homeView(entries);
  if (currentId() !== id) return; // another country was opened while this one loaded
  $('page').replaceChildren(view);
  document.title = entry ? `${entry.name} – histmap` : 'Countries – histmap';
  if (first) $('list').querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
  else {
    window.scrollTo(0, 0);
    (view.querySelector('h1[tabindex]') ?? $('page')).focus({ preventScroll: true });
  }
}

async function start() {
  try {
    const view = sessionStorage.getItem(VIEW_KEY);
    if (view?.startsWith('#')) $('tab-map').href = `./${view}`;
  } catch { /* no storage: the tab opens the map at its start view */ }
  try {
    entries = await once('index.json');
  } catch {
    $('page').replaceChildren(errorView('The list of countries is not available now. Load the page again.'));
    return;
  }
  showList();
  await showPage(true);
  window.addEventListener('hashchange', () => showPage());
  find.addEventListener('input', showList);
  find.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const first = $('list').querySelector('a');
    if (first) location.hash = first.hash;
  });
  // A source number goes to its source, and a part name to its part, but the hash stays the country.
  $('page').addEventListener('click', (e) => {
    const link = e.target.closest('a[data-source], a[data-part]');
    if (!link) return;
    e.preventDefault();
    const { source, part } = link.dataset;
    const target = $(source ? `source-${source}` : part);
    target?.scrollIntoView({ block: source ? 'center' : 'start' });
    target?.focus({ preventScroll: true });
  });
}

start();
