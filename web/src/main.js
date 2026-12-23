// Wiring: data, map, controls, hash (spec 5).
import 'maplibre-gl/dist/maplibre-gl.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/eb-garamond/400.css';
import '@fontsource/eb-garamond/400-italic.css';
import '@fontsource/ibm-plex-mono/400.css';
import * as maplibregl from 'maplibre-gl';
// Vite bundles MapLibre's worker (it imports a shared chunk), so the default worker URL does not work.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { PMTiles, Protocol } from 'pmtiles';
import { createRangeCache } from './archive-cache.js';
import { ENTRY_BYTES, createPrefetcher, viewTileZoom, viewTiles } from './border-prefetch.js';
import { baseStyle, fallbackStyle, localGlyphsUrl } from './basemap.js';
import { BORDER_ROLES, canonicalId, isBorderSource, keepBorders, slotsOf } from './border-swap.js';
import { bordersFor, createBorderStore } from './borders.js';
import { globeChangeCamera } from './camera.js';
import { citiesFor, namedQids, parseCities, withoutCityLabels } from './cities.js';
import { countryPageId } from './countries/ids.js';
import { CURRENT_YEAR, DATA_BASE, DATA_VERSION, MIN_YEAR, SEARCH_API } from './config.js';
import { addEraImage, placementsFor, preloadEraImages } from './drawings/index.js';
import { nameHoverText } from './era-styles/countries.js';
import { EMPTY_TILES, borderSource } from './era-styles/build.js';
import { paletteHash } from './era-styles/identity.js';
import { ERA_DEFS, eraArchiveFor, eraHasAreas, eraStyleFor } from './era-styles/index.js';
import { PROVINCE_LINES_FILE, PROVINCE_LINES_FROM, PROVINCE_NAMES_FROM } from './era-styles/today.js';
import { ERAS, eraFor, erasByDistance, neighbourEras } from './eras.js';
import { itemsFilter } from './filters.js';
import { GLOBE_CONFIG, mergeGlobes } from './globes.js';
import { bindHalo, pointOnGlobe } from './halo.js';
import { defaultState, formatHash, parseHash } from './hash.js';
import { CIRCLE_LAYER, DARK_LOOK, LABEL_LAYER, NO_SELECTION, PLANET_LOOK, SELECTED_SOURCE, SOURCE_ID, labelText, parseQids, withItems } from './items-layer.js';
import { hoverText, panelModel, wheelName } from './panel-model.js';
import { noLabelQids, parseProvinces, provincesFor, qidNumbers } from './provinces.js';
import { RELIEF_PROTOCOL, createReliefProtocol } from './relief.js';
import { CACHE_PROTOCOL, createRequestCache } from './request-cache.js';
import { GLYPH_RANGES, glyphUrls, styleDataUrls } from './style-assets.js';
import { eraPresets } from './timescale.js';
import {
  bindFuture, bindPanelClose, bindPanelToggle, bindPlayToggle, bindSearch, bindShareLink, bindShortcuts, bindSlider,
  bindUndated, buildEraPresets, buildEraTicks, buildGlobeMenu, buildGroupList, clearMessage, clearMessageIf, closePanel,
  closeWheel, hideHover, isWheelOpen, markPreset, openPanel, openWheel, setEra, setGlobeKind, setLoading,
  setPlaying, setSnapshotLabel, showHover, showMessage, showSummary, updatePlanetUndatedHint,
} from './ui.js';
import { createSearchApi } from './search-api.js';
import { normalizeQuery, parseSearchIndex, rangeForItem, searchPlaces } from './search.js';
import { pickWheelItems, wheelLayout } from './wheel.js';
import { stateHover, stateOf, statePanel, stateSummary } from './state-panel.js';
import { debounce, perFrame, throttle, trailing } from './schedule.js';
import { fetchSummary } from './wiki.js';
import { workerCountFor } from './workers.js';
import { formatYear } from './years.js';

maplibregl.setWorkerUrl(workerUrl);
maplibregl.setWorkerCount(workerCountFor(navigator.hardwareConcurrency));

const protocol = new Protocol();
maplibregl.addProtocol('pmtiles', protocol.tile);
maplibregl.addProtocol(RELIEF_PROTOCOL, createReliefProtocol());
// An empty border source (EMPTY_TILES) gets empty tiles: zero bytes are a valid vector tile with no layers.
maplibregl.addProtocol('histmap-empty', async () => ({ data: new ArrayBuffer(0) }));
/** The glyphs URL of the era styles (basemap.js). */
const GLYPHS = localGlyphsUrl(document.baseURI);
// The glyph PBFs and the old water load once a page (request-cache.js); the prefetch of the other eras fills it.
const requestCache = createRequestCache({ glyphBase: GLYPHS.slice(0, GLYPHS.indexOf('{fontstack}')), glyphRanges: GLYPH_RANGES });
maplibregl.addProtocol(CACHE_PROTOCOL, requestCache.protocol);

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

const PMTILES = 'pmtiles://';
const rangeCache = createRangeCache(); // the byte ranges of all border archives (archive-cache.js)
/** The tile size of the border sources (era-styles/build.js borderSource: the MapLibre default). */
const BORDER_TILE_SIZE = 512;

/** Opens a border archive (Plan K) for the pmtiles protocol; it reads its byte ranges through the range cache.
 *  Only the header (one request, with the root directory) is on the path of the borders. */
async function openBorderArchive(url) {
  // why: an archive the store let go while it showed keeps its instance (inUse), so an open again uses it
  if (protocol.get(url)) return;
  const p = new PMTiles(rangeCache.source(url));
  await p.getHeader();
  protocol.add(p); // why: only after the load, as in ensureArchive: pmtiles caches a failed header request
}

/** Removes an archive the border store let go from the pmtiles protocol. why: each instance keeps its decoded
 *  root directory (about 0.5 MB), and the protocol keeps every instance it was given. */
function closeBorderArchive(url) {
  protocol.tiles.delete(url);
}

const paletteChecked = new Set(); // the areas archives whose palette was checked (or is checked now)
/** An areas archive made with another identity palette than this code's gives wrong or no fills: the tiles must
 *  be made again (a console warning). Called after its source is set: the metadata is one more request. */
function checkPalette(url) {
  if (paletteChecked.has(url)) return;
  paletteChecked.add(url);
  protocol.get(url)?.getMetadata().then((meta) => {
    if (meta?.palette !== paletteHash()) {
      console.warn(`Border tiles ${url} have palette ${meta?.palette}, the code has ${paletteHash()}: make the border tiles again.`);
    }
  }, () => paletteChecked.delete(url));
}

async function getJson(path) {
  const res = await fetch(dataUrl(path));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** A file of the country pages (public/briefings/): they are a part of the site, not of the map data. */
async function loadBriefing(path) {
  const res = await fetch(`./briefings/${path}`);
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
  if (!SEARCH_API) delete state.item; // item links (#item=) need the search API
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
    transformRequest: requestCache.transform,
  });
  map.addControl(new maplibregl.NavigationControl(), 'top-right');
  // The era images are in the cache before each era style is set (composeStyle). MapLibre 6 does not
  // wait for a `styleimagemissing` listener, so the images come from a resolver.
  map.setMissingStyleImageResolver((id) => {
    addEraImage(map, id);
  });
  bindHalo(map, document.getElementById('halo'));
  // era: the era of the Earth style (remembered while another globe shows); borders: its snapshot years.
  // borderSource(role) and borderLayer(id): the ids on the map now of a border source and layer (border-swap.js).
  const debug = { map, state, globes, ready: false, era: null, borders: null, borderSource: null, borderLayer: null };
  window.histmap = debug;

  // Browsers limit replaceState calls (Safari: 100 in 30 s), so the hash is written at most every 200 ms.
  const writeHash = trailing(() => {
    const c = map.getCenter();
    Object.assign(state, { lat: c.lat, lon: c.lng, z: map.getZoom() });
    history.replaceState(null, '', formatHash(state));
    // The Map link of the Countries tab opens this view again (countries/main.js).
    try { sessionStorage.setItem('histmap:view', location.hash); } catch { /* no storage: it opens the start view */ }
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
  let provincesList = [];
  let provincesPromise = null;
  const loadProvinces = () => (provincesPromise ??= firstBorders.then(() => getJson('provinces.json')).then((json) => {
    provincesList = parseProvinces(json);
    return provincesList;
  }, () => {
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
  // The historical provinces get no marker label in the older eras either (Plan J: the era styles write their
  // names). Decoration too, loaded like states.json: if historical-provinces.json fails, their labels show; a
  // failed load is tried again at the next settle.
  let historicalQids = []; // the QIDs (numbers) of historical-provinces.json; empty until it loads
  let historicalPromise = null;
  const loadHistoricalProvinces = () => (historicalPromise ??= getJson('historical-provinces.json').then(parseQids, () => {
    historicalPromise = null;
    return [];
  }));
  /** The QIDs without a marker label in a style of `era`: the states in a quiet look, and the provinces: those of
   *  provinces.json in the today era, the historical provinces in an older era. */
  const noLabelFor = (era) => noLabelQids(era, lookOf(era).quiet, { states, provinces: provinceQids, historical: historicalQids });
  /** The marker look of `era` (PLANET_LOOK on non-Earth globes so surface labels appear at low zoom). */
  const lookOf = (era, globe = currentGlobe()) => (era ? ERA_DEFS[era].look : (globe?.slug && globe.slug !== 'earth' ? PLANET_LOOK : DARK_LOOK));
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
    // A quiet look leaves out the labels of the states, languages and provinces (today: provinces.json; an older
    // era: the historical provinces) loaded so far. The style does not wait for those lists: at the first
    // load that cost about 180 ms (their JSON parse came first). syncStates sets the labels again when a
    // list arrives; the loads start here.
    if (lookOf(era).quiet) {
      loadStates();
      loadLanguages();
      if (era !== 'today') loadHistoricalProvinces();
    }
    if (era === 'today') loadProvinces();
    // The marker archive loads beside the base style (which may load an era raster archive), not after it.
    const [{ style }, , markers] = await Promise.all([
      baseStyle(globe, fetch, 10000, ensureArchive, { endYear: year }),
      era && hasImages(era) ? preloadEraImages(era, devicePixelRatio) : null,
      globe.url ? ensureArchive(globe.url).then(() => true, () => false) : null,
    ]);
    requestCache.keepSources(styleDataUrls(style)); // why: the old water loads once a page, not at each era change
    if (!globe.url) return { style, era, filters: null, message: null };
    try {
      if (!markers) throw new Error('marker archive');
      const look = lookOf(era, globe);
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
  /** Rasterise the images of the other eras in idle time, the nearest first, one era per idle callback. why: a
   *  click into any era (a far one too, such as Antiquity from Today) then finds its drawings. An era's images are
   *  about 0.1-0.2 megapixels (about 0.5 MB at pixel ratio 1, 2 MB at 2) and stay cached as after a visit; with
   *  the data saver on or above pixel ratio 2, only the eras next to `era` (less memory and work). */
  function preloadOtherEras(era) {
    const token = ++preloadToken; // a newer style replaces this chain
    const all = !navigator.connection?.saveData && devicePixelRatio <= 2;
    const queue = (all ? erasByDistance(era) : neighbourEras(era)).filter(hasImages); // the today era draws no images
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

  let prefetchToken = 0;
  let prefetchEra = null; // the era whose prefetch of the other eras starts once its borders show; null when started or none
  /** Resolves when the page is visible. */
  const visible = () => new Promise((r) => {
    if (!document.hidden) r();
    else document.addEventListener('visibilitychange', function seen() {
      if (document.hidden) return;
      document.removeEventListener('visibilitychange', seen);
      r();
    });
  });
  /** The border archives that the era button `preset` shows, as [year, part]: the end snapshot (its areas first
   *  if its era style has fills, then its lines), then the start snapshot (lines only). */
  function buttonArchives(years, preset) {
    const { start, end } = bordersFor(years, preset.from, preset.to);
    const out = eraHasAreas(preset.to) ? [[end, 'areas'], [end, 'lines']] : [[end, 'lines']];
    return start === null ? out : [...out, [start, 'lines']];
  }
  /** Queues in `chain` the files of the era style of `year` that are not in their caches yet: the glyph PBFs of its
   *  text layers shown at `zoom` and its GeoJSON files (request-cache.js). Their promises go into `loads`. */
  function queueStyleFiles(chain, year, zoom, loads) {
    const style = eraStyleFor(year, { glyphs: GLYPHS, dataBase: dataUrl('') });
    const files = styleDataUrls(style);
    requestCache.keepSources(files);
    for (const url of [...glyphUrls(style, zoom), ...files]) {
      loads.push(chain.task(() => requestCache.has(url), () => requestCache.prefetch(url)));
    }
  }
  /** In idle time, load into the range cache (raw, at most 3 requests at once, at most 8 MB; border-prefetch.js):
   *  first the archives of the era buttons next to `era` (start and end snapshots) with their tiles of the view
   *  as it is now, each followed by the glyphs and GeoJSON files of its era style (queueStyleFiles; the glyphs
   *  count against the 8 MB too); then, in the next idle time, the entry (header, root, metadata) of the archives
   *  of every other era button, and after all entries the same tiles and files for each of those buttons, the
   *  nearest era first, one button per idle time. So a click on any button finds them (a far era too, such as
   *  Antiquity from Today). The tiles of a view are about 0.1-0.3 MB per button; the glyphs load once a page
   *  (request-cache.js), at most about 3 MB for all fonts. Called once the borders of `era` show (syncBorders):
   *  a failing border load prefetches nothing (each request would fail and log an error too). It pauses while
   *  the page is hidden; not with the data saver on. */
  function prefetchOtherEras(era) {
    const token = ++prefetchToken; // a newer style replaces this chain
    if (navigator.connection?.saveData) return;
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 200));
    /** False when a newer chain started; waits while the page is hidden. */
    const live = async () => {
      if (document.hidden) await visible();
      return token === prefetchToken;
    };
    const run = async () => {
      try {
        if (!(await live())) return;
        const chain = createPrefetcher(rangeCache, { live });
        // why: the view when the chain starts; a later camera move does not restart it
        const b = map.getBounds();
        const bounds = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
        const zoom = map.getZoom();
        const years = await borders.years();
        const tilesQueued = new Set(); // archive URLs whose tiles of the view are queued
        /** Queues the tiles of the view of the archives of `preset` (each after its entry) and the files of its era
         *  style into `loads`, in an idle time of its own; false when the chain takes no more. why: the archive
         *  opens (root decode) and the style build are main-thread work, also when all bytes are cached */
        const queueButton = async (preset, loads) => {
          await new Promise((r) => idle(r));
          if (chain.stopped || !(await live())) return false;
          for (const [year, part] of buttonArchives(years, preset)) {
            const url = await borders.url(year, part);
            if (tilesQueued.has(url)) continue;
            tilesQueued.add(url);
            if (!(await chain.range(url, 0, ENTRY_BYTES))) return false;
            const archive = protocol.get((await borders.archive(year, part)).slice(PMTILES.length));
            const h = await archive.getHeader();
            const view = viewTiles(bounds, viewTileZoom(zoom, h.maxZoom, BORDER_TILE_SIZE, h.minZoom));
            loads.push((await chain.tiles(archive, url, view)).done);
          }
          queueStyleFiles(chain, preset.to, zoom, loads);
          return true;
        };
        const near = neighbourEras(era);
        const order = erasByDistance(era);
        const buttons = eraPresets().filter((p) => p.id !== 'all');
        const loads = [];
        for (const preset of buttons.filter((p) => near.includes(eraFor(p.to)))) {
          if (!(await queueButton(preset, loads))) return;
        }
        await Promise.all(loads);
        if (chain.stopped || !(await live())) return;
        await new Promise((r) => idle(r));
        const others = buttons.filter((p) => !near.includes(eraFor(p.to)))
          .sort((p, q) => order.indexOf(eraFor(p.to)) - order.indexOf(eraFor(q.to)));
        // why: the entries of all first, so a click on any button soon finds at least its archive headers
        const entries = new Set();
        for (const preset of others) {
          for (const [year, part] of buttonArchives(years, preset)) {
            const url = await borders.url(year, part);
            if (!tilesQueued.has(url) && !entries.has(url)) entries.add(url);
          }
        }
        await Promise.all([...entries].map((url) => chain.range(url, 0, ENTRY_BYTES)));
        if (chain.stopped || !(await live())) return;
        const more = [];
        for (const preset of others) {
          if (!(await queueButton(preset, more))) return;
        }
        await Promise.all(more);
      } catch {
        // why: a prefetch is only a head start; the era change loads (and reports) what it needs
      }
    };
    map.once('idle', () => idle(run)); // the borders on the map come first
  }

  /** Call after each setStyle: the border and drawing sources are empty again. `noLabel`: how many
   *  QIDs the marker labels of the style leave out (composeStyle). `plan`: the keepBorders plan of an era
   *  change that keeps the old borders until the new ones are in. */
  function styleChanged(era, style, noLabel = 0, plan = null) {
    shownEra = era;
    prefetchToken++; // the chain of the old style stops
    prefetchEra = era; // syncBorders starts the new one once these borders show
    if (era) preloadOtherEras(era);
    else preloadToken++; // no chain continues on a globe without eras
    slots = plan ? plan.slots : slotsOf(style);
    swapMoves = plan ? plan.moves : [];
    retire = plan ? plan.retire : { layers: [], sources: [] };
    tilesIn.clear();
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

  let stateTable = null; // public/briefings/states/map.json, from the first use of a name of an old map
  let lastWheel = null; // { point, items, more } of the last opened wheel, for "Back to N places"
  let playTimer = null;
  let playingStep = false;
  function stopPlay() {
    if (playTimer !== null) {
      clearInterval(playTimer);
      playTimer = null;
    }
    setPlaying(false);
  }

  async function showGlobe(slug, animate = false) {
    const my = ++generation;
    stopPlay();
    lastWheel = null;
    debug.ready = false;
    globeIdle = false;
    globeBordersDone = false;
    globeLoading = true;
    bordersGeneration++; // drop border loads for the old style
    selected = null; // the selection ring belongs to the old globe
    const globe = globes.find((g) => g.slug === slug) ?? globes[0];
    state.globe = globe.slug;
    const isEarth = hasEras(globe);
    setGlobeKind(isEarth, state.undated);
    if (!isEarth) setSnapshotLabel(null);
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
  // why: inUse keeps the archives of the border sources on the map (shown, parked or kept until a swap) in the
  // protocol; pmtiles would make a new instance for a tile of a missing one, but without the range cache
  const borders = createBorderStore(getJson, dataUrl(''), openBorderArchive, undefined, {
    onEvict: closeBorderArchive,
    inUse: (url) => borderArchivesOnMap().has(url),
  });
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
      const plan = keepPlan(style);
      map.setStyle(plan ? plan.style : style, { diff: true });
      styleChanged(era, style, noLabel, plan);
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

  // The border sources on the map (border-swap.js): role -> { sid, layers, parked, url }. A new snapshot loads
  // in a new source whose layers are parked at the bottom of the style; the old ones show until its tiles are in.
  // Then `swapMoves` ([layer, before]) put the parked layers in place and the layers and sources of `retire` go.
  let slots = {};
  let swapMoves = [];
  let retire = { layers: [], sources: [] };
  let suffix = 0; // the last ~n of a new border source
  const tilesIn = new Set(); // the border sources that have had a tile (or a tile error) since they were made
  map.on('sourcedata', (e) => {
    if (e.tile && isBorderSource(e.sourceId)) tilesIn.add(e.sourceId);
  });
  map.on('error', (e) => {
    // why: no message when tile ranges fail after the header opened (the borders stay blank): spec 4.5 covers the open only
    if (isBorderSource(e.sourceId)) tilesIn.add(e.sourceId);
  });

  /** The id on the map of the border layer `id` (as built) that shows now (null if none shows: a parked
   *  layer does not); `id` for another layer. */
  function liveLayer(id) {
    for (const slot of Object.values(slots)) {
      const own = slot.layers.find((l) => canonicalId(l) === id);
      if (own) return slot.parked ? (retire.layers.find((l) => canonicalId(l) === id) ?? null) : own;
    }
    return id;
  }
  debug.borderSource = (role) => slots[role]?.sid ?? null;
  debug.borderLayer = liveLayer;

  /** The URLs (no `pmtiles://`) of the border archives of the sources on the map: the shown and parked ones,
   *  and the ones that show until a swap. */
  function borderArchivesOnMap() {
    const urls = new Set();
    const add = (tiles) => {
      if (tiles?.startsWith(PMTILES)) urls.add(tiles.slice(PMTILES.length).replace(/\/\{z\}\/\{x\}\/\{y\}$/, ''));
    };
    for (const slot of Object.values(slots)) add(slot.url);
    for (const sid of [...Object.values(slots).map((slot) => slot.sid), ...retire.sources]) {
      add(map.getSource(sid)?.serialize().tiles?.[0]);
    }
    return urls;
  }

  /** The plan (border-swap.js) for an era change to `style` that keeps the borders and fills on the map until
   *  the new ones are in; null if none show. The old country names go at once. why: kept names take the
   *  label space of the new era's city names until the swap (seconds on a slow machine). */
  function keepPlan(style) {
    try {
      const parked = new Set(swapMoves.map(([id]) => id));
      const keep = map.getLayersOrder().filter((id) => {
        const layer = map.getLayer(id);
        return isBorderSource(layer.source) && layer.type !== 'symbol' && !parked.has(id)
          && map.getSource(layer.source)?.tiles?.[0] !== EMPTY_TILES;
      });
      return keep.length ? keepBorders(map.getStyle(), style, keep, ++suffix) : null;
    } catch {
      return null; // why: a style that has not loaded yet has no borders to keep
    }
  }

  /** Resolves true when the border sources exist; false if a newer border load started first. */
  async function bordersReady(my) {
    const ready = () => slots.start && slots.end && map.getSource(slots.start.sid) && map.getSource(slots.end.sid);
    while (my === bordersGeneration && !ready()) {
      await new Promise((r) => map.once('styledata', r));
    }
    return my === bordersGeneration;
  }

  /** Shows the archive `url` (a `pmtiles://` URL) in the border source of `role`; null empties the source. The
   *  source is made again, with its layers in their places (parked layers stay parked). why: not setTiles or
   *  setUrl: MapLibre 6.11 reloads the tiles of a changed source with races (a tile that loads during a style
   *  update or another reload parses its old data again), so the old borders, or none, could stay; setUrl also
   *  keeps the `tiles` of the source. */
  function setBorderTiles(role, url) {
    const slot = slots[role];
    if (!slot || !map.getSource(slot.sid)) return;
    const { sid } = slot;
    const order = map.getLayersOrder();
    const on = order.filter((l) => map.getLayer(l).source === sid);
    // Each layer goes back before the next layer that stays, so the layers on the source keep their order.
    const before = (lid) => order.slice(order.indexOf(lid) + 1).find((l) => !on.includes(l));
    const layers = on.map((lid) => [map.getLayer(lid).serialize(), before(lid)]);
    for (const lid of on) map.removeLayer(lid);
    map.removeSource(sid);
    tilesIn.delete(sid);
    map.addSource(sid, borderSource(url ? `${url}/{z}/{x}/{y}` : EMPTY_TILES));
    for (const [layer, next] of layers) map.addLayer(layer, next);
    slot.url = url;
  }

  /** Loads the archive `url` for `role` in a new source, with copies of the role's layers parked at the bottom
   *  of the style; the shown source and layers stay until the swap (no frame without borders). */
  function stageBorderTiles(role, url) {
    const old = slots[role];
    const n = ++suffix;
    const sid = `${canonicalId(old.sid)}~${n}`;
    map.addSource(sid, borderSource(`${url}/{z}/{x}/{y}`));
    const order = map.getLayersOrder();
    const names = old.layers.filter((id) => map.getLayer(id).type === 'symbol');
    const layers = old.layers.map((id) => {
      const layer = { ...map.getLayer(id).serialize(), id: `${canonicalId(id)}~${n}`, source: sid };
      map.addLayer(layer, order[0]);
      // why: just below the old layer, whose place it takes when that goes; an old name layer goes at once (as
      // in keepPlan), so the copy goes below the next layer above it. That layer is never removed before the
      // swap (only the end role has names), so the order of the roles in todo does not matter
      const before = names.includes(id) ? order.slice(order.indexOf(id) + 1).find((l) => !names.includes(l)) : id;
      swapMoves.push([layer.id, before]);
      return layer.id;
    });
    for (const id of names) map.removeLayer(id);
    retire.layers.push(...old.layers.filter((id) => !names.includes(id)));
    retire.sources.push(old.sid);
    slots[role] = { sid, layers, parked: true, url };
  }

  /** Puts the parked border layers in place and removes the old ones, all before the next frame. */
  function swapBorders() {
    for (const [id, before] of swapMoves) if (map.getLayer(id)) map.moveLayer(id, before);
    for (const id of retire.layers) if (map.getLayer(id)) map.removeLayer(id);
    for (const sid of retire.sources) {
      if (!map.getSource(sid)) continue;
      map.removeSource(sid);
      tilesIn.delete(sid);
    }
    for (const slot of Object.values(slots)) slot.parked = false;
    swapMoves = [];
    retire = { layers: [], sources: [] };
  }

  /** Resolves true when the parked border sources have their tiles in view and the swap is done (at once if
   *  nothing waits); false if a newer border load started first (that one waits and swaps). */
  async function bordersSwapped(my) {
    const loaded = (slot) => !slot.parked || !slot.url || (map.getSource(slot.sid) && map.isSourceLoaded(slot.sid)
      // why: a source made a moment ago has no tiles yet and counts as loaded; it is loaded once a tile came
      && (tilesIn.has(slot.sid) || map.loaded()));
    while (my === bordersGeneration && swapMoves.length && !Object.values(slots).every(loaded)) {
      await new Promise((r) => {
        const done = () => {
          map.off('sourcedata', done);
          map.off('idle', done);
          r();
        };
        map.on('sourcedata', done);
        map.on('idle', done);
      });
    }
    if (my !== bordersGeneration) return false;
    if (swapMoves.length) swapBorders();
    return true;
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
      if (todo.length) {
        const part = (id) => (id === 'areas' ? 'areas' : 'lines');
        if (todo.some((id) => want[id] !== null)) {
          fetching = true;
          bordersLoading++;
          setLoading(true);
        }
        const urls = await Promise.all(todo.map((id) => (want[id] === null ? null : borders.archive(want[id], part(id)))));
        if (!(await bordersReady(my))) return;
        todo.forEach((role, i) => {
          // A new snapshot in place of a shown one loads beside it; an empty or a parked source is made again.
          if (urls[i] && bordersShown[role] !== null && !slots[role].parked) stageBorderTiles(role, urls[i]);
          else setBorderTiles(role, urls[i]);
          bordersShown[role] = want[role];
          if (role === 'areas' && urls[i]) map.once('idle', () => checkPalette(urls[i].slice(PMTILES.length)));
        });
      }
      if (!(await bordersSwapped(my))) return;
      bordersFailed = null;
      debug.borders = { start: snap.start, end: snap.end };
      setSnapshotLabel(snap.end !== null ? `Borders: ${formatYear(snap.end)}` : null);
      if (prefetchEra) {
        prefetchOtherEras(prefetchEra);
        prefetchEra = null;
      }
      if (bordersMessage) {
        // The borders work again: the next failure shows the message again.
        bordersMessage = false;
        clearMessageIf(BORDERS_MESSAGE);
      }
    } catch {
      if (my !== bordersGeneration) return;
      bordersFailed = key; // null if the index failed: then each settle tries again
      debug.borders = null;
      setSnapshotLabel(null);
      // No borders and no names (spec 4.5); the markers still work. Emptied at once (no await), so that the
      // shown state below is always the state of the sources; parked layers go in place first.
      swapBorders();
      for (const role of BORDER_ROLES) setBorderTiles(role, null);
      bordersShown = { start: null, end: null, areas: null };
      if (!bordersMessage) {
        bordersMessage = true;
        showMessage(BORDERS_MESSAGE);
      }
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

  /** In a quiet look, the states and the provinces (in the today era those of provinces.json, in an older era
   *  the historical provinces) get no marker label once states.json and the province list load (a style built
   *  before that has more labels); languages.json hides the labels of language items below zoom 7. */
  async function syncStates() {
    const my = ++statesGeneration;
    const look = lookOf(shownEra);
    if (!shownEra || !look.quiet) return;
    const today = shownEra === 'today';
    const [loaded, provinces, historical, langs] = await Promise.all([
      loadStates(), today ? loadProvinces() : null, today ? null : loadHistoricalProvinces(), loadLanguages(),
    ]);
    if (my !== statesGeneration) return;
    if (loaded.length) states = loaded;
    if (provinces?.length) provinceQids = qidNumbers(provinces);
    if (historical?.length) historicalQids = historical;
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

  const globeMenu = buildGlobeMenu(globes, state.globe, (slug) => {
    closePanel();
    setItemLink(undefined);
    const { start } = globeChangeCamera(matchMedia('(prefers-reduced-motion: reduce)').matches);
    map.jumpTo(start);
    showGlobe(slug, true);
  });
  const groupList = buildGroupList(groups, state.groups, (list) => {
    state.groups = list;
    applyFilter();
  });
  const undatedCtrl = bindUndated(state.undated, (on) => {
    state.undated = on;
    updatePlanetUndatedHint(hasEras(currentGlobe()), on);
    applyFilter();
  });
  const futureCtrl = bindFuture(state.future, (on) => {
    state.future = on;
    applyFilter();
  });
  const slider = bindSlider(state.from, state.to, (from, to) => {
    if (!playingStep) stopPlay();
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
    stopPlay();
    slider.setRange(from, to);
    dragFilter.flush();
    settleSoon.flush();
  });
  markPreset(state.from, state.to);
  bindPanelToggle();
  // With SEARCH_API: search through the API, and item links (#item=). Without it: search.json, no item links.
  const searchApi = SEARCH_API ? createSearchApi({ base: SEARCH_API, version: DATA_VERSION }) : null;
  // The item link (#item=) is in the hash only while the panel of a searched or linked item is open.
  const setItemLink = (qid) => {
    if (!searchApi) return;
    const next = Number.isInteger(qid) && qid > 0 ? qid : undefined;
    if (state.item === next) return;
    state.item = next;
    writeHash();
  };
  bindPanelClose(() => {
    select(null);
    setItemLink(undefined);
  });

  const togglePlay = async () => {
    if (playTimer !== null) {
      stopPlay();
      return;
    }
    if (!hasEras(currentGlobe())) return;
    let years = [];
    try {
      years = await borders.years();
    } catch {
      years = [];
    }
    const inRange = years.filter((y) => y >= MIN_YEAR && y <= CURRENT_YEAR);
    const steps = inRange.length ? inRange : Array.from({ length: 50 }, (_, i) => Math.min(CURRENT_YEAR, MIN_YEAR + i * 100));
    const span = Math.max(10, Math.min(200, state.to - state.from || 100));
    const advance = () => {
      if (!hasEras(currentGlobe())) {
        stopPlay();
        return;
      }
      const next = steps.find((y) => y > state.to) ?? steps[0];
      const lo = Math.max(MIN_YEAR, next - span);
      playingStep = true;
      slider.setRange(lo, next);
      playingStep = false;
      dragFilter.flush();
      settleSoon.flush();
    };
    setPlaying(true);
    advance();
    playTimer = setInterval(advance, 1400);
  };
  bindPlayToggle(togglePlay);

  bindShareLink(() => {
    const c = map.getCenter();
    Object.assign(state, { lat: c.lat, lon: c.lng, z: map.getZoom() });
    history.replaceState(null, '', formatHash(state));
    return location.href;
  });

  const stepEra = (delta) => {
    const presets = eraPresets().filter((p) => p.id !== 'all');
    const curEra = eraFor(state.to);
    const idx = Math.max(0, presets.findIndex((p) => eraFor(p.to) === curEra));
    const next = presets[Math.max(0, Math.min(presets.length - 1, idx + delta))];
    if (!next) return;
    stopPlay();
    slider.setRange(next.from, next.to);
    dragFilter.flush();
    settleSoon.flush();
  };
  bindShortcuts({
    onPrevEra: () => stepEra(-1),
    onNextEra: () => stepEra(1),
    onTogglePlay: togglePlay,
  });

  const groupNameOf = (g) => groups.find((x) => x.index === g)?.name ?? 'Place';
  let searchIndex = [];
  let searchIndexPromise = null;
  let searchCtrl = { refresh: () => {} };
  // With SEARCH_API, search.json is not loaded: the API answers for each query on every globe. Its rows are the
  // index for that query (and globe) only; until they come (or when the API fails) the local results show.
  let apiAsked = null; // { query, globe } of the last API call
  let apiIndex = { query: null, globe: null, rows: [] };
  let latestQuery = null;
  const apiIndexFor = (query, globe) => {
    if (apiIndex.query === query && apiIndex.globe === globe) return apiIndex.rows;
    if (normalizeQuery(query).length < 2 || (apiAsked?.query === query && apiAsked.globe === globe)) return [];
    apiAsked = { query, globe };
    searchApi.search(query, globe).then((tuples) => {
      // An answer for an older query (or another globe) is dropped; null keeps the local results.
      if (tuples === null || latestQuery !== query || currentGlobe().slug !== globe) return;
      apiIndex = { query, globe, rows: parseSearchIndex(tuples) };
      searchCtrl.refresh();
    }).catch(() => {}); // a bad answer keeps the local results
    return [];
  };
  const loadSearchIndex = () => (searchIndexPromise ??= getJson('search.json').then((json) => {
    searchIndex = parseSearchIndex(json);
    searchCtrl.refresh();
    return searchIndex;
  }, () => {
    searchIndexPromise = null;
    return [];
  }));

  searchCtrl = bindSearch({
    onOpen() {
      if (currentGlobe().slug === 'earth') {
        if (hasEras(currentGlobe()) && cities.length === 0) loadCities();
        if (!searchApi && searchIndex.length === 0) loadSearchIndex();
      }
    },
    onSearch(query) {
      const isEarth = currentGlobe().slug === 'earth';
      const hasEarthAtlas = hasEras(currentGlobe());
      if (hasEarthAtlas && cities.length === 0) loadCities();
      if (!searchApi && isEarth && searchIndex.length === 0) loadSearchIndex();
      latestQuery = query;
      const countries = [];
      if (hasEarthAtlas && slots.end?.sid && map.getSource(slots.end.sid)) {
        try {
          for (const f of map.querySourceFeatures(slots.end.sid, { sourceLayer: 'lines' })) {
            if (f.properties?.k === 'label' && f.geometry?.type === 'Point') {
              const [lon, lat] = f.geometry.coordinates;
              countries.push({ name: f.properties.name, en: f.properties.en, lat, lon });
            }
          }
        } catch {
          // source may still be loading
        }
      }
      const features = [];
      if (map.getSource(SOURCE_ID)) {
        try {
          for (const f of map.querySourceFeatures(SOURCE_ID, { sourceLayer: 'items' })) {
            // why: geometry is a getter of MapLibre's feature class, so a spread copy has none
            features.push({ ...f, geometry: f.geometry, _groupName: groupNameOf(f.properties?.g) });
          }
        } catch {
          // source may still be loading
        }
      }
      return searchPlaces(query, {
        cities: hasEarthAtlas ? cities : [],
        provinces: hasEarthAtlas ? provincesList : [],
        countries,
        features,
        index: searchApi ? apiIndexFor(query, currentGlobe().slug) : (isEarth ? searchIndex : []),
        groupNameOf,
        year: state.to,
      });
    },
    onPick: pickItem,
  });

  // Search results and item links (#item=): fly to the place; open the panel of an item.
  function pickItem(item) {
    stopPlay();
    closeWheel();
    if (Number.isInteger(item.g) && !state.groups.includes(item.g)) {
      state.groups = [...state.groups, item.g].sort((a, b) => a - b);
      groupList.setSelected(state.groups);
      applyFilter();
    }
    if (item.s !== undefined && item.s !== null) {
      const adj = rangeForItem(item, state.from, state.to, MIN_YEAR, CURRENT_YEAR);
      if (adj) {
        slider.setRange(adj.from, adj.to);
        dragFilter.flush();
        settleSoon.flush();
      }
    }
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    map.flyTo({ center: [item.lon, item.lat], zoom: Math.max(map.getZoom(), item.zoom), duration: reduced ? 0 : 900 });
    if (item.feature) {
      openItem(item.feature, false, true);
    } else if (item.qid !== undefined && item.title) {
      openItem({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [item.lon, item.lat] },
        properties: { qid: item.qid, label: item.name, title: item.title, s: item.s, e: item.e, g: item.g },
      }, false, true);
    } else {
      setItemLink(undefined);
    }
  }

  // #item=: the API gives the item and its globe; on no answer nothing opens (and no message shows).
  async function openLinkedItem(qid) {
    const row = searchApi ? await searchApi.item(qid) : null;
    if (state.item !== qid) return; // the link changed while the API answered
    if (!row || !globes.some((g) => g.slug === row.globe) || !Number.isFinite(row.lat) || !Number.isFinite(row.lon)) {
      setItemLink(undefined);
      return;
    }
    if (row.globe !== state.globe) {
      closePanel();
      globeMenu.setValue(row.globe);
      await showGlobe(row.globe, false);
      if (state.globe !== row.globe) return;
    }
    if (!map.isStyleLoaded()) await new Promise((r) => map.once('idle', r));
    if (state.item !== qid || state.globe !== row.globe) return;
    pickItem({
      name: row.name, lat: row.lat, lon: row.lon, zoom: 7, qid: row.qid, title: row.title || row.name,
      s: row.s ?? null, e: row.e ?? null, g: row.g,
    });
  }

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

  // One marker under the click opens the panel; two or more open the spider wheel.
  // Only a small box is queried: large boxes find almost nothing in globe view (MapLibre).
  const PICK_PX = 12;
  const markersNear = (point) => map
    .queryRenderedFeatures([[point.x - PICK_PX, point.y - PICK_PX], [point.x + PICK_PX, point.y + PICK_PX]], { layers: [CIRCLE_LAYER] })
    .filter((f) => {
      const q = map.project(f.geometry.coordinates);
      return Math.hypot(q.x - point.x, q.y - point.y) <= PICK_PX;
    });

  if (matchMedia('(hover: hover)').matches) {
    // A marker under the pointer gives its hover text; else the topmost map name (a city, province or
    // country name of the era style) gives "Local (English)". The older eras write the names in their own style: there only the
    // name of a state gives a text, its name on its page and its years.
    // The query runs at most once per frame, on the last pointer position; not while the map moves or a
    // mouse button is down (a drag pans the map).
    let hoverPoint = null;
    const updateHover = perFrame(() => {
      const point = hoverPoint;
      if (!point) return;
      const today = shownEra === 'today';
      const layers = HOVER_LAYERS.map(liveLayer).filter((id) => map.getLayer(id) && (id === CIRCLE_LAYER || today || canonicalId(id) === 'country-names'));
      const hits = layers.length && pointOnGlobe(map, point) ? map.queryRenderedFeatures(point, { layers }) : [];
      const marker = hits.find((f) => f.layer.id === CIRCLE_LAYER);
      map.getCanvas().style.cursor = marker ? 'pointer' : '';
      if (marker) {
        const stackCount = new Set(markersNear(point).map((f) => f.properties.qid)).size;
        const base = hoverText(marker.properties);
        showHover(stackCount > 1 ? `${base} (+${stackCount - 1} more)` : base, point.x, point.y);
        return;
      }
      if (!today) {
        const state = hits.length ? oldStateOf(hits[0].properties.name, map.unproject(point)) : null;
        if (state) {
          map.getCanvas().style.cursor = 'pointer';
          showHover(stateHover(state), point.x, point.y);
        } else hideHover();
        return;
      }
      const named = hits.find((f) => nameHoverText(canonicalId(f.layer.id), f.properties));
      if (!named) {
        hideHover();
        return;
      }
      const layer = canonicalId(named.layer.id);
      const page = layer === 'country-names' && countryPageId(named.properties.name);
      if (page) map.getCanvas().style.cursor = 'pointer';
      showHover(`${nameHoverText(layer, named.properties)}${page ? ' · situation and parties' : ''}`, point.x, point.y);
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

  const colorOf = (g) => groups.find((x) => x.index === g)?.color ?? '#888888';
  function showWheelAt(point, items, more) {
    lastWheel = { point, items, more };
    hideHover();
    const layout = wheelLayout(items.length);
    openWheel(
      point,
      items.map((f, k) => ({ ...wheelName(f.properties), color: colorOf(f.properties.g), at: layout[k] })),
      more,
      (k) => openItem(items[k], true),
    );
  }

  // link: the panel is of a searched or linked item (its QID goes into the hash as item=).
  async function openItem(feature, fromWheel = false, link = false) {
    const props = feature.properties;
    setItemLink(link ? Number(props.qid) : undefined);
    const model = panelModel(props, groups);
    if (!fromWheel) lastWheel = null;
    hideHover();
    closeWheel();
    select(feature);
    const total = lastWheel ? lastWheel.items.length + lastWheel.more : 0;
    const back = fromWheel && lastWheel
      ? { backLabel: `Back to ${total} places`, onBack: () => lastWheel && showWheelAt(lastWheel.point, lastWheel.items, lastWheel.more) }
      : {};
    openPanel(model, back);
    showSummary(model.qid, await fetchSummary(props.title));
  }

  /** The page id of the country whose name is at the point (only the today map has pages), or null. */
  function countryPageAt(point) {
    const layers = ['city-labels', 'province-names', 'country-names'].map(liveLayer).filter((id) => map.getLayer(id));
    if (shownEra !== 'today' || !layers.length) return null;
    // why all three layers: the topmost name is the one that the reader sees and clicks
    const [top] = map.queryRenderedFeatures(point, { layers });
    return top && canonicalId(top.layer.id) === 'country-names' ? countryPageId(top.properties.name) : null;
  }

  /** What the name of an old border map opens (state-panel.js), or null; also null until the table is there. */
  function oldStateOf(name, { lng, lat }) {
    if (!stateTable) {
      loadBriefing('states/map.json').then((table) => { stateTable = table; }).catch(() => {});
      return null;
    }
    return name && bordersShown.end !== null ? stateOf(stateTable, { name, year: bordersShown.end, lon: ((lng + 540) % 360) - 180, lat }) : null;
  }
  /** The name of the state at the point of an old map: the name that the reader clicks, or the coloured land. */
  function oldNameAt(point) {
    for (const layer of ['country-names', 'fills']) {
      const id = liveLayer(layer);
      const [top] = id && map.getLayer(id) ? map.queryRenderedFeatures(point, { layers: [id] }) : [];
      if (top?.properties.name) return top.properties.name;
    }
    return null;
  }
  async function openOldState(e) {
    const name = oldNameAt(e.point);
    if (!name) return;
    stateTable ??= await loadBriefing('states/map.json').catch(() => null);
    const state = oldStateOf(name, e.lngLat);
    if (!state) return;
    setItemLink(undefined);
    lastWheel = null;
    hideHover();
    select(null);
    const model = statePanel(state);
    openPanel(model);
    showSummary(model.qid, await stateSummary(state, loadBriefing));
  }

  map.on('click', (e) => {
    closeWheel();
    if (!map.getLayer(CIRCLE_LAYER) || !pointOnGlobe(map, e.point)) return;
    const { items, more } = pickWheelItems(markersNear(e.point));
    if (items.length === 0) {
      const id = countryPageAt(e.point);
      if (id) location.assign(`./country/${id}`);
      else if (shownEra !== 'today') openOldState(e);
      return;
    }
    if (items.length === 1) {
      openItem(items[0]);
      return;
    }
    showWheelAt(e.point, items, more);
  });
  map.on('movestart', () => {
    lastWheel = null;
    closeWheel();
  });
  // A click on a panel (not the map) also closes the wheel.
  document.addEventListener('pointerdown', (e) => {
    if (isWheelOpen() && !e.target.closest('#wheel') && !e.target.closest('#map')) closeWheel();
  });

  // React to manual hash edits or browser history navigation.
  window.addEventListener('hashchange', () => {
    const next = parseHash(location.hash, defaultState(groups.length), globes.map((g) => g.slug), groups.length);
    if (!searchApi) delete next.item;
    stopPlay();
    lastWheel = null;
    closeWheel();
    const globeChanged = next.globe !== state.globe;
    const itemChanged = next.item !== state.item;
    Object.assign(state, next);
    state.item = next.item;
    if (itemChanged && !globeChanged && closePanel()) select(null);
    globeMenu.setValue(state.globe);
    groupList.setSelected(state.groups);
    undatedCtrl.setValue(state.undated);
    futureCtrl.setValue(state.future);
    slider.setRange(state.from, state.to, true);
    markPreset(state.from, state.to);
    map.jumpTo({ center: [state.lon, state.lat], zoom: state.z });
    if (globeChanged) {
      closePanel();
      showGlobe(state.globe, false);
    } else {
      updatePlanetUndatedHint(hasEras(currentGlobe()), state.undated);
      applyFilter();
      settle();
    }
    if (itemChanged && state.item !== undefined) openLinkedItem(state.item);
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
  if (state.item !== undefined) openLinkedItem(state.item);
}

start();
