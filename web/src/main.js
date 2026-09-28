// Wiring: data, map, controls, hash (spec 5).
import 'maplibre-gl/dist/maplibre-gl.css';
import * as maplibregl from 'maplibre-gl';
// Vite bundles MapLibre's worker (it imports a shared chunk), so the default worker URL does not work.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { PMTiles, Protocol } from 'pmtiles';
import { baseStyle, fallbackStyle } from './basemap.js';
import { DATA_BASE } from './config.js';
import { itemsFilter } from './filters.js';
import { GLOBE_CONFIG, mergeGlobes } from './globes.js';
import { defaultState, formatHash, parseHash } from './hash.js';
import { CIRCLE_LAYER, LABEL_LAYER, withItems } from './items-layer.js';
import { panelModel } from './panel-model.js';
import {
  bindPanelClose, bindPanelToggle, bindSlider, bindUndated, buildGlobeMenu, buildGroupList,
  clearMessage, openPanel, showMessage, showSummary,
} from './ui.js';
import { perFrame, trailing } from './schedule.js';
import { fetchSummary } from './wiki.js';

maplibregl.setWorkerUrl(workerUrl);

const protocol = new Protocol();
maplibregl.addProtocol('pmtiles', protocol.tile);

async function getJson(path) {
  const res = await fetch(new URL(path, new URL(DATA_BASE, document.baseURI)));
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

  const map = new maplibregl.Map({
    container: 'map',
    style: fallbackStyle(),
    center: [state.lon, state.lat],
    zoom: state.z,
    attributionControl: { compact: true },
  });
  map.addControl(new maplibregl.NavigationControl(), 'top-right');
  const debug = { map, state, globes, ready: false };
  window.histmap = debug;

  // Browsers limit replaceState calls (Safari: 100 in 30 s), so the hash is written at most every 200 ms.
  const writeHash = trailing(() => {
    const c = map.getCenter();
    Object.assign(state, { lat: c.lat, lon: c.lng, z: map.getZoom() });
    history.replaceState(null, '', formatHash(state));
  }, 200);

  // Each setFilter reloads all tiles of the source, so filters change at most once per frame.
  const applyFilter = perFrame(() => {
    const f = itemsFilter(state);
    for (const id of [CIRCLE_LAYER, LABEL_LAYER]) if (map.getLayer(id)) map.setFilter(id, f);
    writeHash();
  });

  let generation = 0;
  async function showGlobe(slug) {
    const my = ++generation;
    debug.ready = false;
    const globe = globes.find((g) => g.slug === slug) ?? globes[0];
    state.globe = globe.slug;
    const { style } = await baseStyle(globe);
    let full = style;
    let message = null;
    if (globe.url) {
      try {
        // pmtiles caches a failed header request, so an archive is added only after it loads.
        if (!protocol.get(globe.url)) {
          const p = new PMTiles(globe.url);
          await p.getHeader();
          protocol.add(p);
        }
        full = withItems(style, globe.url, groups, itemsFilter(state));
      } catch {
        message = `Markers for ${globe.name} are not available now.`;
      }
    }
    if (my !== generation) return; // a newer globe change started
    if (message) showMessage(message);
    else if (!dataFailed) clearMessage();
    map.setStyle(full, { diff: false });
    map.once('idle', () => {
      if (my === generation) debug.ready = true;
    });
    writeHash();
  }

  buildGlobeMenu(globes, state.globe, (slug) => {
    map.jumpTo({ center: [0, 20], zoom: 1.5 });
    showGlobe(slug);
  });
  buildGroupList(groups, state.groups, (list) => {
    state.groups = list;
    applyFilter();
  });
  bindUndated(state.undated, (on) => {
    state.undated = on;
    applyFilter();
  });
  bindSlider(state.from, state.to, (from, to) => {
    state.from = from;
    state.to = to;
    applyFilter();
  });
  bindPanelToggle();
  bindPanelClose();

  map.on('moveend', writeHash);
  map.on('mouseenter', CIRCLE_LAYER, () => { map.getCanvas().style.cursor = 'pointer'; });
  map.on('mouseleave', CIRCLE_LAYER, () => { map.getCanvas().style.cursor = ''; });
  map.on('click', CIRCLE_LAYER, async (e) => {
    const props = e.features?.[0]?.properties;
    if (!props) return;
    const model = panelModel(props, groups);
    openPanel(model);
    showSummary(model.qid, await fetchSummary(props.title));
  });

  await showGlobe(state.globe);
}

start();
