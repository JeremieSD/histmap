// The files that an era style needs besides its tiles (Plan K task 8): the glyph PBFs of its fontstacks and the
// GeoJSON files of its sources. Both are read from the built style, so that the prefetch of the other eras (main.js)
// needs no list of its own. (No era has web fonts of its own since the title cartouche went, 2026-10-25.)

/** The glyph range files in public/fonts, range 0-255 first, then in the order of how often the older eras asked
 *  for them (Plan K task 7 probe: Mappa 6 ranges, Blaeu 5). why: the names use Latin letters with marks and
 *  dashes, which are in all of these ranges. */
export const GLYPH_RANGES = ['0-255', '8192-8447', '256-511', '7680-7935', '512-767', '768-1023'];

/** The output of a `['step', ['zoom'], ...]` expression at `zoom`; undefined for another expression. */
function zoomStep(expr, zoom) {
  if (!Array.isArray(expr) || expr[0] !== 'step' || !Array.isArray(expr[1]) || expr[1][0] !== 'zoom') return undefined;
  let out = expr[2];
  for (let i = 3; i + 1 < expr.length; i += 2) if (zoom >= expr[i]) out = expr[i + 1];
  return out;
}

/** Whether `layer` can draw at map zoom `zoom`: its minzoom and maxzoom, its visibility, and a filter that is a zoom
 *  step whose value at this zoom is `false` (the city names below zoom 2). */
export function layerShownAt(layer, zoom) {
  if (layer.minzoom !== undefined && zoom < layer.minzoom) return false;
  if (layer.maxzoom !== undefined && zoom >= layer.maxzoom) return false;
  if (layer.layout?.visibility === 'none') return false;
  return zoomStep(layer.filter, zoom) !== false;
}

/** The fontstacks (font names joined with commas, as MapLibre puts them in the glyphs URL) of the text layers of
 *  `style` that can draw at `zoom`, each once. */
export function styleFontstacks(style, zoom) {
  const stacks = new Set();
  for (const layer of style.layers ?? []) {
    const font = layer.layout?.['text-font'];
    if (layer.type !== 'symbol' || !Array.isArray(font) || !font.every((f) => typeof f === 'string')) continue;
    if (layerShownAt(layer, zoom)) stacks.add(font.join(','));
  }
  return [...stacks];
}

/** The glyph PBF URLs of `style` at `zoom`, as MapLibre makes them: range 0-255 of every fontstack first, then
 *  the other ranges. Empty for a style without a glyphs URL. */
export function glyphUrls(style, zoom) {
  if (!style.glyphs) return [];
  const stacks = styleFontstacks(style, zoom);
  return GLYPH_RANGES.flatMap((range) => stacks.map((stack) => style.glyphs.replace('{fontstack}', stack).replace('{range}', range)));
}

/** The URLs of the GeoJSON sources of `style` that load a file (the old water). */
export function styleDataUrls(style) {
  return Object.values(style.sources ?? {}).filter((s) => s.type === 'geojson' && typeof s.data === 'string').map((s) => s.data);
}
