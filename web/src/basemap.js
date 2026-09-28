// Base maps: a configured style, or the fallback dark sphere with a grid (spec 5.2).
import { GLYPHS_URL } from './config.js';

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
    sources: { graticule: { type: 'geojson', data: graticule() } },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#2b2b2b' } },
      { id: 'graticule', type: 'line', source: 'graticule', paint: { 'line-color': '#5a5a5a', 'line-width': 0.6 } },
    ],
  };
}

export async function baseStyle(globe, fetchFn = fetch, timeoutMs = 10000) {
  if (globe.basemap.kind !== 'style') return { style: fallbackStyle(), usedFallback: false };
  try {
    const res = await fetchFn(globe.basemap.url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const style = await res.json();
    return { style: { ...style, projection: { type: 'globe' } }, usedFallback: false };
  } catch {
    return { style: fallbackStyle(), usedFallback: true };
  }
}
