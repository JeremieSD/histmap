// Base maps: era styles for the atlas Earth, raster planet maps, a configured style, or the fallback grid (spec 5.2).
import { CURRENT_YEAR, DATA_BASE, GLYPHS_URL } from './config.js';
import { eraArchiveFor, eraStyleFor } from './era-styles/index.js';
import { SKY, TOKENS } from './tokens.js';

export function graticule(step = 30) {
  const features = [];
  for (let lon = -180; lon < 180; lon += step) {
    const coords = [];
    for (let lat = -85; lat <= 85; lat += 5) coords.push([lon, lat]);
    features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } });
  }
  for (let lat = -90 + step; lat < 90; lat += step) {
    const coords = [];
    for (let lon = -180; lon <= 180; lon += 5) coords.push([lon, lat]);
    features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: coords } });
  }
  return { type: 'FeatureCollection', features };
}

export function fallbackStyle() {
  return {
    version: 8,
    glyphs: GLYPHS_URL,
    projection: { type: 'globe' },
    sky: SKY,
    sources: { graticule: { type: 'geojson', data: graticule() } },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': TOKENS.lapis } },
      { id: 'graticule', type: 'line', source: 'graticule', paint: { 'line-color': TOKENS.gilt, 'line-width': 0.5, 'line-opacity': 0.35 } },
    ],
  };
}

const WORLD = {
  type: 'Feature',
  properties: {},
  geometry: { type: 'Polygon', coordinates: [[[-180, -85.06], [180, -85.06], [180, 85.06], [-180, 85.06], [-180, -85.06]]] },
};

/** USGS mosaic with less saturation and a warm tint, to match the Earth style (spec 7). */
export function rasterStyle(url, attribution) {
  return {
    version: 8,
    glyphs: GLYPHS_URL,
    projection: { type: 'globe' },
    sky: SKY,
    sources: {
      basemap: { type: 'raster', url: `pmtiles://${url}`, tileSize: 256, attribution },
      tint: { type: 'geojson', data: WORLD },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': TOKENS.lapis } },
      {
        id: 'basemap', type: 'raster', source: 'basemap',
        paint: { 'raster-saturation': -0.35, 'raster-contrast': 0.08, 'raster-brightness-max': 0.9 },
      },
      { id: 'tint', type: 'fill', source: 'tint', paint: { 'fill-color': TOKENS.gilt, 'fill-opacity': 0.08 } },
    ],
  };
}

/** The self-hosted glyphs (public/fonts) as the absolute URL MapLibre needs; braces are added after `new URL`, which would encode them. */
export function localGlyphsUrl(baseHref) {
  return `${new URL('fonts/', baseHref).href}{fontstack}/{range}.pbf`;
}

/** The base style of a globe; the atlas Earth gets the era style of `endYear` (era-styles spec 2). */
export async function baseStyle(globe, fetchFn = fetch, timeoutMs = 10000, ensureArchive = async () => {}, {
  endYear = CURRENT_YEAR, baseHref = globalThis.document?.baseURI ?? 'http://localhost/',
} = {}) {
  const b = globe.basemap;
  if (b.kind === 'atlas') {
    const ctx = { glyphs: localGlyphsUrl(baseHref), dataBase: new URL(DATA_BASE, baseHref).href };
    // An era archive (the today terrain raster) is added before the style, as the marker archives are:
    // pmtiles keeps a failed header load for good. Without it the era style leaves the raster out.
    const archive = eraArchiveFor(endYear, ctx);
    if (archive) {
      try {
        await ensureArchive(archive);
      } catch {
        ctx.archiveFailed = true;
      }
    }
    return { style: eraStyleFor(endYear, ctx), usedFallback: false };
  }
  if (b.kind === 'raster') {
    try {
      await ensureArchive(b.url);
      return { style: rasterStyle(b.url, b.attribution), usedFallback: false };
    } catch {
      return { style: fallbackStyle(), usedFallback: true };
    }
  }
  if (b.kind !== 'style') return { style: fallbackStyle(), usedFallback: false };
  try {
    const res = await fetchFn(b.url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const style = await res.json();
    return { style: { ...style, projection: { type: 'globe' }, sky: SKY }, usedFallback: false };
  } catch {
    return { style: fallbackStyle(), usedFallback: true };
  }
}
