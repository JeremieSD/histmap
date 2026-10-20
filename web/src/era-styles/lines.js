// Line sources shared by era styles: the graticule of meridians and parallels.

/** Degrees between the graticule lines. */
const GRATICULE_STEP = 10;

/**
 * The graticule as GeoJSON: meridians (`m: 1`) from 80° S to 80° N and parallels (`m: 0`) from
 * 80° S to 80° N, every `step` degrees, with a vertex every 2° so that the lines follow the globe.
 */
export function graticule(step = GRATICULE_STEP) {
  const features = [];
  const line = (m, coordinates) => features.push({ type: 'Feature', properties: { m }, geometry: { type: 'LineString', coordinates } });
  for (let lon = -180; lon < 180; lon += step) {
    const coords = [];
    for (let lat = -80; lat <= 80; lat += 2) coords.push([lon, lat]);
    line(1, coords);
  }
  for (let lat = -80; lat <= 80; lat += step) {
    const coords = [];
    for (let lon = -180; lon <= 180; lon += 2) coords.push([lon, lat]);
    line(0, coords);
  }
  return { type: 'FeatureCollection', features };
}
