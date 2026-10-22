// Era styles by year (era-styles spec 2): the six era definitions and the style for a year.
import { eraFor } from '../eras.js';
import blaeu from './blaeu.js';
import { buildEraStyle } from './build.js';
import imperial from './imperial.js';
import mappa from './mappa.js';
import pictorial from './pictorial.js';
import ptolemaic from './ptolemaic.js';
import today from './today.js';

/** Era definitions by era id (the ids of `ERAS` in eras.js). */
export const ERA_DEFS = { ptolemaic, mappa, blaeu, imperial, pictorial, today };

/** The MapLibre style of the era that contains `year`; `ctx.glyphs` is the glyphs URL, `ctx.dataBase` the data URL. */
export function eraStyleFor(year, ctx) {
  return buildEraStyle(ERA_DEFS[eraFor(year)], ctx);
}

/** Whether the era style of `year` has the border areas source (a layer on the area features). */
export function eraHasAreas(year) {
  return 'borders-areas' in eraStyleFor(year, { glyphs: '', dataBase: '' }).sources;
}

/** The URL of the PMTiles archive that the era style of `year` reads (the today terrain raster), or null. */
export function eraArchiveFor(year, ctx) {
  return ERA_DEFS[eraFor(year)].archive?.(ctx) ?? null;
}
