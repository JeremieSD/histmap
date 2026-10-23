// Wiring: data, map, controls, hash (spec 5).
import 'maplibre-gl/dist/maplibre-gl.css';
import '@fontsource/cinzel/400.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/400-italic.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/oswald/600.css';
import '@fontsource/unifrakturmaguntia/400.css';
import * as maplibregl from 'maplibre-gl';
// Vite bundles MapLibre's worker (it imports a shared chunk), so the default worker URL does not work.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { PMTiles, Protocol } from 'pmtiles';
import { baseStyle, fallbackStyle } from './basemap.js';
import { bordersFor, createBorderStore } from './borders.js';
import { globeChangeCamera } from './camera.js';
import { citiesFor, namedQids, parseCities, withoutCityLabels } from './cities.js';
import { DATA_BASE } from './config.js';
import { addEraImage, placementsFor, preloadEraImages } from './drawings/index.js';
import { nameHoverText } from './era-styles/countries.js';
import { EMPTY_TILES } from './era-styles/build.js';
import { paletteHash } from './era-styles/identity.js';
import { ERA_DEFS, eraArchiveFor, eraHasAreas } from './era-styles/index.js';
import { PROVINCE_LINES_FILE, PROVINCE_LINES_FROM, PROVINCE_NAMES_FROM } from './era-styles/today.js';
import { ERAS, eraFor, neighbourEras } from './eras.js';
import { itemsFilter } from './filters.js';
import { GLOBE_CONFIG, mergeGlobes } from './globes.js';
import { bindHalo, pointOnGlobe } from './halo.js';
import { defaultState, formatHash, parseHash } from './hash.js';
import { CIRCLE_LAYER, DARK_LOOK, LABEL_LAYER, NO_SELECTION, SELECTED_SOURCE, SOURCE_ID, labelText, parseQids, withItems } from './items-layer.js';
import { hoverText, panelModel, wheelName } from './panel-model.js';
import { parseProvinces, provincesFor, qidNumbers } from './provinces.js';
import { RELIEF_PROTOCOL, createReliefProtocol } from './relief.js';
import {
  bindPanelClose, bindPanelToggle, bindSlider, bindUndated, buildEraPresets, buildEraTicks, buildGlobeMenu,
  buildGroupList, clearMessage, clearMessageIf, closePanel, closeWheel, hideHover, isWheelOpen, markPreset,
  openPanel, openWheel, setEra, setLoading, showHover, showMessage, showSummary,
} from './ui.js';
import { pickWheelItems, wheelLayout } from './wheel.js';
import { debounce, perFrame, throttle, trailing } from './schedule.js';
import { fetchSummary } from './wiki.js';

maplibregl.setWorkerUrl(workerUrl);

const protocol = new Protocol();
maplibregl.addProtocol('pmtiles', protocol.tile);
maplibregl.addProtocol(RELIEF_PROTOCOL, createReliefProtocol());
// An empty border source (EMPTY_TILES) gets empty tiles: zero bytes are a valid vector tile with no layers.
maplibregl.addProtocol('histmap-empty', async () => ({ data: new ArrayBuffer(0) }));

/** The layers that give a hover text, top first: the markers, then the map names of the era styles (the
 *  names only in the today era). */
const HOVER_LAYERS = [CIRCLE_LAYER, 'city-labels', 'province-names', 'country-names'];
const BORDERS_MESSAGE = 'Historical borders are not available now.';

/** The absolute URL of `path` in the data folder. */
const dataUrl = (path) => new URL(path, new URL(DATA_BASE, document.baseURI)).href;

const archiveLoads = new Map(); // archive URL -> its header load while it runs
/** pmtiles caches a failed header request, so an archive is added only after it loads. Calls for an
 *  archive whose header loads now share that load; a failed load is not kept, so the next call tries again. */
async function ensureArchive(url) {
  if (protocol.get(url)) return;
  if (!archiveLoads.has(url)) {
    const p = new PMTiles(url);
    archiveLoads.set(url, p.getHeader().then(() => protocol.add(p)).finally(() => archiveLoads.delete(url)));
  }
  await archiveLoads.get(url);
}

/** Opens a border archive (Plan K) for the pmtiles protocol. An areas archive made with another identity
 *  palette than this code's gives wrong or no fills: the tiles must be made again (a console warning). */
async function openBorderArchive(url) {
  const p = new PMTiles(url);
  const areas = url.endsWith('.areas.pmtiles');
  // why: only the areas metadata is read (the palette); the metadata is one more request after the header
  const meta = areas ? await p.getMetadata() : await p.getHeader();
  protocol.add(p); // why: only after the load, as in ensureArchive: pmtiles caches a failed header request
  if (areas && meta?.palette !== paletteHash()) {
    console.warn(`Border tiles ${url} have palette ${meta?.palette}, the code has ${paletteHash()}: make the border tiles again.`);
  }
}

async function getJson(path) {
  const res = await fetch(dataUrl(path));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function start() {
  let entries = [];
  let groups = [];
  let dataFailed = false;
  try {
    [entries, groups] = await Promise.all([getJson('globes.json'), getJson('groups.json')]);
  } catch {
    dataFailed = true;
    showMessage('Marker data is not available now.');
  }
  const globes = mergeGlobes(entries, document.baseURI, GLOBE_CONFIG);
  const state = parseHash(location.hash, defaultState(groups.length), globes.map((g) => g.slug), groups.length);
  // The archive headers of the first style (the markers, and an era raster) load while the map is made:
  // the style waits for them, and on a slow network each is a round trip (composeStyle uses these loads).
  {
    const first = globes.find((g) => g.slug === state.globe) ?? globes[0];
    if (first?.url) ensureArchive(first.url).catch(() => {});
    const raster = first?.basemap.kind === 'atlas' ? eraArchiveFor(state.to, { dataBase: dataUrl('') }) : null;
    if (raster) ensureArchive(raster).catch(() => {});
  }

  const map = new maplibregl.Map({
    container: 'map',
    style: fallbackStyle(),
    center: [state.lon, state.lat],
    zoom: state.z,
    fadeDuration: 150, // labels fade in faster after a style change (default 300 ms)
    attributionControl: { compact: true },
  });
  map.addControl(new maplibregl.NavigationControl(), 'top-right');
  // The era images are in the cache before each era style is set (composeStyle). MapLibre 6 does not
  // wait for a `styleimagemissing` listener, so the images come from a resolver.
  map.setMissingStyleImageResolver((id) => {
    addEraImage(map, id);
  });
  bindHalo(map, document.getElementById('halo'));
  // era: the era of the Earth style (remembered while another globe shows); borders: its snapshot years.
  const debug = { map, state, globes, ready: false, era: null, borders: null };
  window.histmap = debug;

  // Browsers limit replaceState calls (Safari: 100 in 30 s), so the hash is written at most every 200 ms.
  const writeHash = trailing(() => {
    const c = map.getCenter();
    Object.assign(state, { lat: c.lat, lon: c.lng, z: map.getZoom() });
    history.replaceState(null, '', formatHash(state));
  }, 200);

  // Each setFilter reloads all tiles of the source, so filters change at most once per frame.
  const applyFilter = perFrame(() => {
    if (map.getLayer(CIRCLE_LAYER)) map.setFilter(CIRCLE_LAYER, itemsFilter(state));
    if (map.getLayer(LABEL_LAYER)) map.setFilter(LABEL_LAYER, labelFilter(shownEra));
    writeHash();
  });
  // During a slider drag the filter changes at most every 120 ms; a release or an era shortcut flushes it.
  const dragFilter = throttle(applyFilter, 120);

  // The city names are decoration: if cities.json fails, the era styles show no city labels and no
  // message (spec 4.5); a failed load is tried again at the next settle.
  // The first border archive opens of the page (start of the page, below); the first loads of cities.json and
  // provinces.json wait for them, so on a slow network the borders, which the first view waits for, get
  // the bandwidth first (NET 20: ready about 200 ms sooner, Plan H Task 9).
  let firstBorders = Promise.resolve();
  let cities = []; // the loaded cities; empty until cities.json loads
  let citiesYear = null; // the end year of the city names on the map (set at each settle)
  let citiesNamed = ''; // the QIDs of the cities named in `citiesYear`, joined
  let citiesPromise = null;
  const loadCities = () => (citiesPromise ??= firstBorders.then(() => getJson('cities.json')).then(parseCities, () => {
    citiesPromise = null;
    return [];
  }));
  // The province names are decoration too (today style only): no names and no message if provinces.json fails.
  let provincesPromise = null;
  const loadProvinces = () => (provincesPromise ??= firstBorders.then(() => getJson('provinces.json')).then(parseProvinces, () => {
    provincesPromise = null;
    return [];
  }));
  // The states and former states get no marker label in a quiet look (the today era): the country names
  // name them. Decoration too: if states.json fails, their labels show; a failed load is tried again at the next settle.
  let states = []; // the QIDs of states.json; empty until it loads
  let statesPromise = null;
  const loadStates = () => (statesPromise ??= getJson('states.json').then(parseQids, () => {
    statesPromise = null;
    return [];
  }));
  // The languages get no marker label below zoom 7 in a quiet look: they sit near the middle of their
  // country and repeat its name. Decoration too, loaded like states.json.
  let languages = []; // the QIDs of languages.json; empty until it loads
  let languagesPromise = null;
  const loadLanguages = () => (languagesPromise ??= getJson('languages.json').then(parseQids, () => {
    languagesPromise = null;
    return [];
  }));
  /** The QIDs without a marker label below zoom 7 in a style of `era`: the languages in a quiet look. */
  const lowNoLabelFor = (era) => (lookOf(era).quiet ? languages : []);
  // The items that are provinces get no marker label in the today era either: the province names name them.
  let provinceQids = []; // the QIDs (numbers) of provinces.json; empty until it loads
  /** The QIDs without a marker label in a style of `era`: the states in a quiet look, and the provinces in the today era. */
  const noLabelFor = (era) => {
    if (!lookOf(era).quiet) return [];
    return era === 'today' && provinceQids.length ? [...new Set([...states, ...provinceQids])] : states;
  };
  /** The marker look of `era` (the dark look without an era style). */
  const lookOf = (era) => (era ? ERA_DEFS[era].look : DARK_LOOK);
  /** Whether the style of `era` draws images (drawings, sea pattern, name ribbons) that must be rasterised first. */
  const hasImages = (era) => ERA_DEFS[era].drawings !== false;
  /** The marker label filter: in an era style, the era city name replaces the marker label of a city named then. */
  const labelFilter = (era) => (era ? withoutCityLabels(itemsFilter(state), cities, citiesYear) : itemsFilter(state));
  /** Both marker filters for a style of `era`, as text: a style built with other filters needs applyFilter. */
  const filterKey = (era) => JSON.stringify([itemsFilter(state), labelFilter(era)]);
  /** Sets the city names to the end year; true if the set of named cities changed. */
  function updateCityNames() {
    citiesYear = state.to;
    const named = namedQids(cities, citiesYear).join(',');
    if (named === citiesNamed) return false;
    citiesNamed = named;
    return true;
  }

  const hasEras = (globe) => globe.basemap.kind === 'atlas';
  const currentGlobe = () => globes.find((g) => g.slug === state.globe) ?? globes[0];

  /** The full style of `globe` (base map and markers) for the current state; `era` is null without era styles. */
  async function composeStyle(globe) {
    const year = state.to;
    const era = hasEras(globe) ? eraFor(year) : null;
    // A quiet look leaves out the labels of the states, languages and (today) provinces loaded so far.
    // The style does not wait for those lists: at the first load that cost about 180 ms (their JSON
    // parse came first). syncStates sets the labels again when a list arrives; the loads start here.
    if (lookOf(era).quiet) {
      loadStates();
      loadLanguages();
    }
    if (era === 'today') loadProvinces();
    // The marker archive loads beside the base style (which may load an era raster archive), not after it.
    const [{ style }, , markers] = await Promise.all([
      baseStyle(globe, fetch, 10000, ensureArchive, { endYear: year }),
      era && hasImages(era) ? preloadEraImages(era, devicePixelRatio) : null,
      globe.url ? ensureArchive(globe.url).then(() => true, () => false) : null,
    ]);
    if (!globe.url) return { style, era, filters: null, message: null };
    try {
      if (!markers) throw new Error('marker archive');
      const look = lookOf(era);
      const filters = filterKey(era);
      const noLabel = noLabelFor(era);
      const lowNoLabel = lowNoLabelFor(era);
      const full = withItems(style, globe.url, groups, itemsFilter(state), look, labelFilter(era), noLabel, lowNoLabel);
      // `noLabel`: how many QIDs the marker labels leave out (syncStates sets more when a list loads later).
      return { style: full, era, filters, noLabel: noLabel.length + lowNoLabel.length, message: null };
    } catch {
      return { style, era, filters: null, message: `Markers for ${globe.name} are not available now.` };
    }
  }

  let shownEra = null; // the era of the style on the map; null if the map has no era style
  let bordersShown = { start: null, end: null, areas: null }; // the snapshot year in each border source; null = empty
  let bordersAreas = false; // whether the style on the map has the areas source
  let drawingsShown = null; // "era:ids" of the data in the drawings source
  let yearShown = null; // the end year in the `year` global state of the style on the map
  let drawingsGeneration = 0;
  let citiesShown = null; // the names in the cities source, joined
  let citiesGeneration = 0;
  let provincesShown = null; // the names in the provinces source, joined
  let provincesGeneration = 0;
  let noLabelShown = 0; // how many QIDs the marker labels of the style on the map leave out (states, provinces, languages)
  let statesGeneration = 0;
  let preloadToken = 0;
  /** Rasterise the images of the eras next to `era` in idle time, one era per idle callback. */
  function preloadNeighbours(era) {
    const token = ++preloadToken; // a newer style replaces this chain
    const queue = neighbourEras(era).filter(hasImages); // the today era draws no images
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 200));
    const step = () => {
      if (token !== preloadToken || !queue.length) return;
      if (document.hidden) { // wait until the page is visible again
        document.addEventListener('visibilitychange', step, { once: true });
        return;
      }
      preloadEraImages(queue.shift(), devicePixelRatio).catch(() => {}).finally(() => idle(step));
    };
    map.once('idle', () => idle(step)); // the style on the map comes first
  }

  /** Call after each setStyle: the border and drawing sources are empty again. `noLabel`: how many
   *  QIDs the marker labels of the style leave out (composeStyle). */
  function styleChanged(era, style, noLabel = 0) {
    shownEra = era;
    if (era) preloadNeighbours(era);
    else preloadToken++; // no chain continues on a globe without eras
    bordersFailed = null; // a style change tries a failed load again
    bordersAreas = Boolean(style.sources['borders-areas']);
    if (era) debug.era = era;
    setEra(era ? ERAS.find((e) => e.id === era) : null);
    bordersShown = { start: null, end: null, areas: null };
    debug.borders = null;
    drawingsShown = null;
    yearShown = null; // a new style has no global state
    if (era) syncYear();
    drawingsGeneration++; // drop a drawing update that waits for the old style
    citiesShown = null;
    citiesGeneration++; // drop a city update that waits for the old style
    provincesShown = null;
    provincesGeneration++; // drop a province update that waits for the old style
    noLabelShown = noLabel;
    statesGeneration++; // drop a label update that waits for the old style
  }

  /**
   * The dated layers of the era styles (the old water, the Imperial lines) filter by the `year` global state.
   * A new style is set at once if it is loaded (a style diff), else when it loads, before its first frame.
   */
  let yearOnLoad = false; // a style.load listener waits to set the year
  function setYearState(year) {
    try {
      map.setGlobalStateProperty('year', year);
    } catch {
      // why: MapLibre throws before the style is loaded; style.load comes before the first tiles are laid out
      if (yearOnLoad) return; // the waiting listener reads state.to when it runs
      yearOnLoad = true;
      map.once('style.load', () => {
        yearOnLoad = false;
        if (shownEra) map.setGlobalStateProperty('year', state.to);
      });
    }
  }

  let generation = 0;
  let globeLoading = false;
  // `debug.ready` waits for the first idle after a globe change and for its first border load.
  let globeIdle = false;
  let globeBordersDone = false;
  function checkReady() {
    if (debug.ready || !globeIdle || !globeBordersDone) return;
    if (map.loaded() && !map.isMoving()) {
      debug.ready = true;
      return;
    }
    const my = generation;
    map.once('idle', () => {
      if (my === generation) debug.ready = true;
    });
  }

  async function showGlobe(slug, animate = false) {
    const my = ++generation;
    debug.ready = false;
    globeIdle = false;
    globeBordersDone = false;
    globeLoading = true;
    bordersGeneration++; // drop border loads for the old style
    selected = null; // the selection ring belongs to the old globe
    const globe = globes.find((g) => g.slug === slug) ?? globes[0];
    state.globe = globe.slug;
    const { style: full, era, noLabel, message } = await composeStyle(globe);
    if (my !== generation) return; // a newer globe change started
    globeLoading = false;
    if (message) showMessage(message);
    else if (!dataFailed) clearMessage();
    // The message area is new, so a border error can show again; failed files are tried again.
    bordersMessage = false;
    bordersFailed = null;
    globeBordersDone = !hasEras(globe); // only the era styles have borders
    map.setStyle(full, { diff: false });
    styleChanged(era, full, noLabel);
    settle();
    if (animate) {
      const { end } = globeChangeCamera(matchMedia('(prefers-reduced-motion: reduce)').matches);
      if (end) map.easeTo(end);
    }
    map.once('idle', () => {
      if (my !== generation) return;
      globeIdle = true;
      checkReady();
    });
    writeHash();
  }

  // Era style and borders follow the range after it stops for 250 ms, or at once when a handle is
  // let go or an era shortcut is picked (era-styles spec 2.1, 4.5).
  // why: absolute URLs, as for the terrain archive: the pmtiles URLs are fetched in the protocol, not by getJson
  const borders = createBorderStore(getJson, dataUrl(''), openBorderArchive);
  let settleGeneration = 0;
  let bordersGeneration = 0;
  let bordersFailed = null; // "start,end" of the last failed load; retried at the next snapshot change
  let bordersMessage = false; // the error shows once until the next globe change replaces the message

  async function settle() {
    const my = ++settleGeneration;
    const globe = currentGlobe();
    if (globeLoading || !hasEras(globe)) {
      debug.era = eraFor(state.to); // showGlobe builds this era when Earth shows again
      return;
    }
    // With cities.json loaded, the names of the end year go into this settle's filter, so syncCities
    // does not change the filter again. If a newer settle replaces this one before setStyle, the
    // cached names can be ahead of the map; that is safe only because each newer settle comes after
    // a slider change, whose applyFilter reads the newer names.
    const namesChanged = cities.length > 0 && updateCityNames();
    if (eraFor(state.to) !== shownEra) {
      const { style, era, filters, noLabel } = await composeStyle(globe);
      if (my !== settleGeneration || globeLoading || state.globe !== globe.slug) return;
      map.setStyle(style, { diff: true });
      styleChanged(era, style, noLabel);
      select(selected); // the diff empties the selection source
      if (filters !== filterKey(era)) applyFilter(); // the filter changed while the style was built
    } else if (namesChanged) {
      applyFilter();
    }
    syncBorders();
    syncYear();
    syncDrawings();
    syncCities();
    syncProvinces();
    syncStates();
  }
  const settleSoon = debounce(settle, 250);

  /** Resolves true when the border sources exist; false if a newer border load started first. */
  async function bordersReady(my) {
    while (my === bordersGeneration && !(map.getSource('borders-start') && map.getSource('borders-end'))) {
      await new Promise((r) => map.once('styledata', r));
    }
    return my === bordersGeneration;
  }

  /** Shows the archive `url` (a `pmtiles://` URL) in the border source `id`; null empties the source. */
  function setBorderTiles(id, url) {
    // why: setTiles, not setUrl: a source made with `tiles` keeps them over the TileJSON of a new url
    map.getSource(`borders-${id}`)?.setTiles([url ? `${url}/{z}/{x}/{y}` : EMPTY_TILES]);
  }

  /** Resolves at the next tile or source event, or when the map is idle (then every source is loaded). */
  function nextSourceData() {
    return new Promise((resolve) => {
      const done = () => {
        map.off('sourcedata', done);
        map.off('idle', done);
        resolve();
      };
      map.on('sourcedata', done);
      map.on('idle', done);
    });
  }

  /** Resolves true when no tile of the border sources `ids` ('start', 'end', 'areas') loads now; false if a newer
   *  border load started first. why: MapLibre 6.11 reloads a tile that still loads by parsing its old data
   *  again, so the tiles of a new archive set then would not show (and old borders would stay). */
  async function bordersSettled(my, ids) {
    const busy = () => ids.some((id) => map.getSource(`borders-${id}`) && !map.isSourceLoaded(`borders-${id}`));
    while (my === bordersGeneration && busy()) await nextSourceData();
    return my === bordersGeneration;
  }

  let bordersLoading = 0; // border loads that open archives now
  /** The loading bar shows while the map loads or a border archive opens. */
  function loadingEnded() {
    if (bordersLoading === 0 && map.loaded()) setLoading(false);
  }

  async function syncBorders() {
    const my = ++bordersGeneration;
    let key = null;
    let fetching = false;
    try {
      const years = await borders.years();
      if (my !== bordersGeneration) return;
      const snap = bordersFor(years, state.from, state.to);
      key = `${snap.start},${snap.end}`;
      if (key === bordersFailed) return;
      // Only the sources whose snapshot changed are opened and set; the start source shows lines only.
      // A style without area layers has no areas source.
      const want = { start: snap.start, end: snap.end, areas: bordersAreas ? snap.end : null };
      const todo = Object.keys(want).filter((id) => want[id] !== bordersShown[id]);
      if (todo.length === 0) return;
      const part = (id) => (id === 'areas' ? 'areas' : 'lines');
      if (todo.some((id) => want[id] !== null)) {
        fetching = true;
        bordersLoading++;
        setLoading(true);
      }
      const urls = await Promise.all(todo.map((id) => (want[id] === null ? null : borders.archive(want[id], part(id)))));
      if (!(await bordersReady(my)) || !(await bordersSettled(my, todo))) return;
      todo.forEach((id, i) => {
        setBorderTiles(id, urls[i]);
        bordersShown[id] = want[id];
      });
      bordersFailed = null;
      debug.borders = { start: snap.start, end: snap.end };
      if (bordersMessage) {
        // The borders work again: the next failure shows the message again.
        bordersMessage = false;
        clearMessageIf(BORDERS_MESSAGE);
      }
    } catch {
      if (my !== bordersGeneration) return;
      bordersFailed = key; // null if the index failed: then each settle tries again
      bordersShown = { start: null, end: null, areas: null };
      debug.borders = null;
      // No borders and no names (spec 4.5); the markers still work.
      if (!bordersMessage) {
        bordersMessage = true;
        showMessage(BORDERS_MESSAGE);
      }
      const all = ['start', 'end', 'areas'];
      if (await bordersSettled(my, all)) for (const id of all) setBorderTiles(id, null);
    } finally {
      if (fetching) {
        bordersLoading--;
        loadingEnded();
      }
      // The first border load of a globe is done (or nothing had to change); a newer load that
      // replaced it does this when it ends.
      if (my === bordersGeneration && !globeBordersDone) {
        globeBordersDone = true;
        checkReady();
      }
    }
  }

  /** Sets the `year` global state of an era style to the end year: the dated layers (the old water, the
   *  Imperial railways and cables) change inside one era too. Its own call, not part of syncDrawings: an era
   *  without drawings (`drawings: false`) still needs the year. */
  function syncYear() {
    if (!shownEra || yearShown === state.to) return;
    setYearState(state.to);
    yearShown = state.to;
  }

  /** Shows the drawings of the shown era for the end year (era-styles spec 5.3). */
  async function syncDrawings() {
    const my = ++drawingsGeneration;
    const era = shownEra;
    if (!era || !hasImages(era)) return; // the today era draws no images
    const year = state.to;
    const data = placementsFor(era, year);
    const key = `${era}:${data.features.map((f) => f.id).join(',')}`;
    if (key === drawingsShown) return;
    while (my === drawingsGeneration && !map.getSource('drawings')) {
      await new Promise((r) => map.once('styledata', r));
    }
    if (my !== drawingsGeneration) return;
    map.getSource('drawings').setData(data);
    drawingsShown = key;
  }

  /** Shows the city names of the end year in the era style (spec 4.5). */
  async function syncCities() {
    const my = ++citiesGeneration;
    if (!shownEra) return;
    const loaded = await loadCities();
    if (my !== citiesGeneration) return;
    cities = loaded;
    // The marker labels of the cities named in the end year give way to the era names.
    if (updateCityNames()) applyFilter();
    const data = citiesFor(cities, citiesYear);
    const key = data.features.map((f) => f.properties.name).join('|');
    if (key === citiesShown) return;
    while (my === citiesGeneration && !map.getSource('cities')) {
      await new Promise((r) => map.once('styledata', r));
    }
    if (my !== citiesGeneration) return;
    map.getSource('cities').setData(data);
    citiesShown = key;
  }

  /** Shows the province names of the end year in the today style (the only style with a provinces source).
   *  Below zoom PROVINCE_NAMES_FROM the names do not show, so their data is not set (it cost about 25 ms of
   *  worker time per era or range change at CPU 4x); zooming in sets it. */
  async function syncProvinces() {
    const my = ++provincesGeneration;
    if (shownEra !== 'today') return;
    if (map.getZoom() < PROVINCE_NAMES_FROM) {
      provincesShown = null; // the source may hold the names of an older range: set them when zoomed in
      return;
    }
    const loaded = await loadProvinces();
    if (my !== provincesGeneration) return;
    const data = provincesFor(loaded, state.to);
    const key = data.features.map((f) => f.properties.name).join('|');
    if (key === provincesShown) return;
    while (my === provincesGeneration && !map.getSource('provinces')) {
      await new Promise((r) => map.once('styledata', r));
    }
    if (my !== provincesGeneration) return;
    map.getSource('provinces').setData(data);
    provincesShown = key;
  }

  // The province lines file (today style) gets into its source only from zoom PROVINCE_LINES_FROM, where its
  // layer starts: the globe view does not load and parse it. Once per style: a new style has a new, empty source.
  let provinceLinesSource = null; // the source that was given the file URL
  function syncProvinceLines() {
    if (map.getZoom() < PROVINCE_LINES_FROM) return;
    const source = map.getSource('province-lines');
    if (!source || source === provinceLinesSource) return; // no today style (yet), or done
    source.setData(dataUrl(PROVINCE_LINES_FILE));
    provinceLinesSource = source;
  }
  map.on('zoomend', syncProvinceLines);
  map.on('zoomend', () => {
    if (shownEra === 'today' && provincesShown === null && map.getZoom() >= PROVINCE_NAMES_FROM) syncProvinces();
  });
  map.on('styledata', syncProvinceLines);
  // A failed load of the file (no message: the lines are decoration) is tried again at the next sync.
  map.on('error', (e) => {
    if (e.sourceId === 'province-lines') provinceLinesSource = null;
  });

  /** In a quiet look, the states (and in the today era the provinces) get no marker label once states.json
   *  and provinces.json load (a style built before that has more labels); languages.json hides the labels
   *  of language items below zoom 7. */
  async function syncStates() {
    const my = ++statesGeneration;
    const look = lookOf(shownEra);
    if (!shownEra || !look.quiet) return;
    const [loaded, provinces, langs] = await Promise.all([
      loadStates(), shownEra === 'today' ? loadProvinces() : null, loadLanguages(),
    ]);
    if (my !== statesGeneration) return;
    if (loaded.length) states = loaded;
    if (provinces?.length) provinceQids = qidNumbers(provinces);
    if (langs.length) languages = langs;
    const noLabel = noLabelFor(shownEra);
    const lowNoLabel = lowNoLabelFor(shownEra);
    const count = noLabel.length + lowNoLabel.length;
    if (count <= noLabelShown) return; // the lists only grow: nothing new to leave out
    while (my === statesGeneration && !map.getLayer(LABEL_LAYER)) {
      if (map.isStyleLoaded() && !map.getSource(SOURCE_ID)) return; // a style without markers
      await new Promise((r) => map.once('styledata', r));
    }
    if (my !== statesGeneration) return;
    map.setLayoutProperty(LABEL_LAYER, 'text-field', labelText(look, noLabel, lowNoLabel));
    noLabelShown = count;
  }

  // Gilt ring on the place in the info panel (the source exists only on globes with markers).
  let selected = null;
  const select = (feature) => {
    selected = feature;
    const data = feature
      ? { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: feature.geometry }] }
      : NO_SELECTION;
    map.getSource(SELECTED_SOURCE)?.setData(data);
  };

  buildGlobeMenu(globes, state.globe, (slug) => {
    closePanel();
    const { start } = globeChangeCamera(matchMedia('(prefers-reduced-motion: reduce)').matches);
    map.jumpTo(start);
    showGlobe(slug, true);
  });
  buildGroupList(groups, state.groups, (list) => {
    state.groups = list;
    applyFilter();
  });
  bindUndated(state.undated, (on) => {
    state.undated = on;
    applyFilter();
  });
  const slider = bindSlider(state.from, state.to, (from, to) => {
    state.from = from;
    state.to = to;
    markPreset(from, to);
    dragFilter();
    settleSoon();
  }, () => {
    dragFilter.flush();
    settleSoon.flush();
  });
  buildEraTicks();
  // An era shortcut changes the style and borders at once, without the 250 ms wait of a drag.
  buildEraPresets((from, to) => {
    slider.setRange(from, to);
    dragFilter.flush();
    settleSoon.flush();
  });
  markPreset(state.from, state.to);
  bindPanelToggle();
  bindPanelClose(() => select(null));

  map.on('dataloading', () => setLoading(true));
  map.on('idle', loadingEnded);

  map.on('moveend', writeHash);
  map.on('mouseenter', CIRCLE_LAYER, (e) => {
    if (pointOnGlobe(map, e.point)) map.getCanvas().style.cursor = 'pointer';
  });
  map.on('mouseleave', CIRCLE_LAYER, () => {
    map.getCanvas().style.cursor = '';
    hideHover();
  });
  if (matchMedia('(hover: hover)').matches) {
    // A marker under the pointer gives its hover text; else the topmost map name (a city, province or
    // country name of the era style) gives "Local (English)". The map names have it only in the today
    // era: the older eras write the names in their own style, and a second text would not match the map.
    // The query runs at most once per frame, on the last pointer position; not while the map moves or a
    // mouse button is down (a drag pans the map).
    let hoverPoint = null;
    const updateHover = perFrame(() => {
      const point = hoverPoint;
      if (!point) return;
      const layers = HOVER_LAYERS.filter((id) => map.getLayer(id) && (id === CIRCLE_LAYER || shownEra === 'today'));
      const hits = layers.length && pointOnGlobe(map, point) ? map.queryRenderedFeatures(point, { layers }) : [];
      const marker = hits.find((f) => f.layer.id === CIRCLE_LAYER);
      map.getCanvas().style.cursor = marker ? 'pointer' : '';
      if (marker) {
        showHover(hoverText(marker.properties), point.x, point.y);
        return;
      }
      const name = hits.map((f) => nameHoverText(f.layer.id, f.properties)).find(Boolean);
      if (name) showHover(name, point.x, point.y);
      else hideHover();
    });
    map.on('mousemove', (e) => {
      if (map.isMoving() || e.originalEvent.buttons !== 0) {
        hoverPoint = null;
        hideHover();
        return;
      }
      hoverPoint = e.point;
      updateHover();
    });
    // Leaving the canvas onto a panel gives no layer mouseleave.
    map.on('mouseout', () => {
      hoverPoint = null;
      hideHover();
    });
  }
  async function openItem(feature) {
    const props = feature.properties;
    const model = panelModel(props, groups);
    hideHover();
    closeWheel();
    select(feature);
    openPanel(model);
    showSummary(model.qid, await fetchSummary(props.title));
  }

  // One marker under the click opens the panel; two or more open the spider wheel.
  // Only a small box is queried: large boxes find almost nothing in globe view (MapLibre).
  const PICK_PX = 12;
  const colorOf = (g) => groups.find((x) => x.index === g)?.color ?? '#888888';
  map.on('click', (e) => {
    closeWheel();
    if (!map.getLayer(CIRCLE_LAYER) || !pointOnGlobe(map, e.point)) return;
    const { x, y } = e.point;
    const near = map
      .queryRenderedFeatures([[x - PICK_PX, y - PICK_PX], [x + PICK_PX, y + PICK_PX]], { layers: [CIRCLE_LAYER] })
      .filter((f) => {
        const q = map.project(f.geometry.coordinates);
        return Math.hypot(q.x - x, q.y - y) <= PICK_PX;
      });
    const { items, more } = pickWheelItems(near);
    if (items.length === 0) return;
    if (items.length === 1) {
      openItem(items[0]);
      return;
    }
    hideHover();
    const layout = wheelLayout(items.length);
    openWheel(
      e.point,
      items.map((f, k) => ({ ...wheelName(f.properties), color: colorOf(f.properties.g), at: layout[k] })),
      more,
      (k) => openItem(items[k]),
    );
  });
  map.on('movestart', () => closeWheel());
  // A click on a panel (not the map) also closes the wheel.
  document.addEventListener('pointerdown', (e) => {
    if (isWheelOpen() && !e.target.closest('#wheel') && !e.target.closest('#map')) closeWheel();
  });

  // The border archives (lines, and areas for a style with fills) of the first range open and the city names
  // download while the style is built; the stores keep the loads, so syncBorders and syncCities use them. A failed load
  // is tried again there.
  if (hasEras(currentGlobe())) {
    firstBorders = borders.years().then((years) => {
      const snap = bordersFor(years, state.from, state.to);
      const loads = [];
      for (const year of [snap.start, snap.end]) if (year !== null) loads.push(borders.archive(year, 'lines'));
      if (snap.end !== null && eraHasAreas(state.to)) loads.push(borders.archive(snap.end, 'areas'));
      return Promise.all(loads);
    }).catch(() => {}); // a failed load is tried again by syncBorders; the others go on
    loadCities();
    if (eraFor(state.to) === 'today') loadProvinces();
    if (lookOf(eraFor(state.to)).quiet) {
      loadStates();
      loadLanguages();
    }
  }
  await showGlobe(state.globe);
}

start();
