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
import { baseStyle, fallbackStyle } from './basemap.js';
import { globeChangeCamera } from './camera.js';
import { DATA_BASE } from './config.js';
import { itemsFilter } from './filters.js';
import { GLOBE_CONFIG, mergeGlobes } from './globes.js';
import { bindHalo, pointOnGlobe } from './halo.js';
import { defaultState, formatHash, parseHash } from './hash.js';
import { CIRCLE_LAYER, LABEL_LAYER, NO_SELECTION, SELECTED_SOURCE, withItems } from './items-layer.js';
import { hoverText, panelModel } from './panel-model.js';
import {
  bindPanelClose, bindPanelToggle, bindSlider, bindUndated, buildEraPresets, buildEraTicks, buildGlobeMenu,
  buildGroupList, clearMessage, closePanel, closeWheel, hideHover, isWheelOpen, markPreset, openPanel, openWheel,
  setLoading, showHover, showMessage, showSummary,
} from './ui.js';
import { pickWheelItems, wheelLayout } from './wheel.js';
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
  bindHalo(map, document.getElementById('halo'));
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

  // pmtiles caches a failed header request, so an archive is added only after it loads.
  async function ensureArchive(url) {
    if (protocol.get(url)) return;
    const p = new PMTiles(url);
    await p.getHeader();
    protocol.add(p);
  }

  let generation = 0;
  async function showGlobe(slug, animate = false) {
    const my = ++generation;
    debug.ready = false;
    const globe = globes.find((g) => g.slug === slug) ?? globes[0];
    state.globe = globe.slug;
    const { style } = await baseStyle(globe, fetch, 10000, ensureArchive);
    let full = style;
    let message = null;
    if (globe.url) {
      try {
        await ensureArchive(globe.url);
        full = withItems(style, globe.url, groups, itemsFilter(state));
      } catch {
        message = `Markers for ${globe.name} are not available now.`;
      }
    }
    if (my !== generation) return; // a newer globe change started
    if (message) showMessage(message);
    else if (!dataFailed) clearMessage();
    map.setStyle(full, { diff: false });
    if (animate) {
      const { end } = globeChangeCamera(matchMedia('(prefers-reduced-motion: reduce)').matches);
      if (end) map.easeTo(end);
    }
    map.once('idle', () => {
      if (my === generation) debug.ready = true;
    });
    writeHash();
  }

  // Gilt ring on the place in the info panel (the source exists only on globes with markers).
  const select = (feature) => {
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
    applyFilter();
  });
  buildEraTicks();
  buildEraPresets((from, to) => slider.setRange(from, to));
  markPreset(state.from, state.to);
  bindPanelToggle();
  bindPanelClose(() => select(null));

  map.on('dataloading', () => setLoading(true));
  map.on('idle', () => setLoading(false));

  map.on('moveend', writeHash);
  map.on('mouseenter', CIRCLE_LAYER, (e) => {
    if (pointOnGlobe(map, e.point)) map.getCanvas().style.cursor = 'pointer';
  });
  map.on('mouseleave', CIRCLE_LAYER, () => {
    map.getCanvas().style.cursor = '';
    hideHover();
  });
  if (matchMedia('(hover: hover)').matches) {
    map.on('mousemove', CIRCLE_LAYER, (e) => {
      const props = e.features?.[0]?.properties;
      if (!props || !pointOnGlobe(map, e.point)) {
        hideHover();
        map.getCanvas().style.cursor = '';
        return;
      }
      map.getCanvas().style.cursor = 'pointer';
      showHover(hoverText(props), e.point.x, e.point.y);
    });
    // Leaving the canvas onto a panel gives no layer mouseleave.
    map.on('mouseout', hideHover);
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
      items.map((f, k) => ({ label: hoverText(f.properties), color: colorOf(f.properties.g), at: layout[k] })),
      more,
      (k) => openItem(items[k]),
      (k, px, py) => showHover(hoverText(items[k].properties), px, py),
      hideHover,
    );
  });
  map.on('movestart', () => closeWheel());
  // A click on a panel (not the map) also closes the wheel.
  document.addEventListener('pointerdown', (e) => {
    if (isWheelOpen() && !e.target.closest('#wheel') && !e.target.closest('#map')) closeWheel();
  });

  await showGlobe(state.globe);
}

start();
