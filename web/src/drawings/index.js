// Era drawings (era-styles spec 5): the motif sets, the placements for a year, and the image
// cache that makes each SVG into a bitmap for map.addImage.
import blaeu, { SEA as blaeuSea } from './blaeu.js';
import imperial, { SEA as imperialSea } from './imperial.js';
import mappa, { SEA as mappaSea } from './mappa.js';
import pictorial, { RIBBON as pictorialRibbon, SEA as pictorialSea } from './pictorial.js';
import { PLACEMENTS } from './placements.js';
import ptolemaic, { SEA as ptolemaicSea } from './ptolemaic.js';
import today, { SEA as todaySea } from './today.js';

/** Motif SVG strings by era id, then by subject. */
export const MOTIFS = { ptolemaic, mappa, blaeu, imperial, pictorial, today };

/** Sea pattern SVG string (or null) by era id; its image id is `${era}:sea`. */
export const SEAS = {
  ptolemaic: ptolemaicSea, mappa: mappaSea, blaeu: blaeuSea, imperial: imperialSea, pictorial: pictorialSea, today: todaySea,
};

/**
 * Name label images by era id (`{ svg, stretchX, stretchY, content }`, in view box units); the
 * image id is `${era}:ribbon` (the era definition's `nameImage`).
 */
export const RIBBONS = { pictorial: pictorialRibbon };

/**
 * Subjects placed before all others (sort key 0): a compass rose must show while its rhumb lines do,
 * and Jerusalem is the centre of the mappae mundi.
 */
const FIRST_SUBJECTS = new Set(['compass_rose', 'jerusalem']);

/**
 * The placements that show in `era` when the range ends in `year`; feature ids are PLACEMENTS indexes.
 * `sort` is the placement priority (lower first): 0 for FIRST_SUBJECTS, else the rank.
 */
export function placementsFor(era, year) {
  const motifs = MOTIFS[era] ?? {};
  const features = [];
  PLACEMENTS.forEach((p, i) => {
    if (p.from > year || year > p.to || !motifs[p.subject]) return;
    features.push({
      type: 'Feature',
      id: i,
      properties: {
        icon: `${era}:${p.subject}`, rank: p.rank, scale: p.scale ?? 1, sort: FIRST_SUBJECTS.has(p.subject) ? 0 : p.rank,
      },
      geometry: { type: 'Point', coordinates: [p.lon, p.lat] },
    });
  });
  return { type: 'FeatureCollection', features };
}

// image id -> { data: ImageData, pixelRatio, options }. By design the cache keeps the images of every era that was
// shown or preloaded in idle time (main.js preloadOtherEras; about 0.5 MB each at pixel ratio 1, 2 MB at 2), so an
// era change sets its style without new rasterising.
const images = new Map();

/** The images of `era` as [image id, SVG string, addImage options in view box units or undefined]. */
function eraSvgs(era) {
  const svgs = Object.entries(MOTIFS[era] ?? {}).map(([subject, svg]) => [`${era}:${subject}`, svg]);
  if (SEAS[era]) svgs.push([`${era}:sea`, SEAS[era]]);
  if (RIBBONS[era]) {
    const { svg, ...options } = RIBBONS[era];
    svgs.push([`${era}:ribbon`, svg, options]);
  }
  return svgs;
}

/** `svg` as ImageData at `pixelRatio` device pixels per view box unit. */
async function rasterise(svg, pixelRatio) {
  const [, w, h] = /viewBox="0 0 (\d+) (\d+)/.exec(svg).map(Number);
  const width = Math.round(w * pixelRatio);
  const height = Math.round(h * pixelRatio);
  // Without a width and height an SVG image has no intrinsic size in some browsers.
  const sized = svg.replace('<svg ', `<svg width="${width}" height="${height}" `);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  // A CPU canvas: the first read of a GPU canvas can take hundreds of milliseconds.
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}

/** addImage options (`stretchX`, `stretchY`, `content`) from view box units to image pixels. */
function scaleOptions(options, pixelRatio) {
  const px = (v) => Math.round(v * pixelRatio);
  return Object.fromEntries(Object.entries(options ?? {}).map(([key, value]) => [
    key, key === 'content' ? value.map(px) : value.map((pair) => pair.map(px)),
  ]));
}

const running = new Map(); // `${era}:${pixelRatio}` -> the preload that runs now

/**
 * Makes the bitmaps of `era` (motifs, sea pattern and name ribbon) and caches them; a motif that fails is left out.
 * A second call for the same era and pixel ratio shares the run that is still going.
 */
export function preloadEraImages(era, pixelRatio) {
  const key = `${era}:${pixelRatio}`;
  if (running.has(key)) return running.get(key);
  const run = Promise.all(eraSvgs(era).map(async ([id, svg, options]) => {
    if (images.get(id)?.pixelRatio === pixelRatio) return;
    try {
      images.set(id, { data: await rasterise(svg, pixelRatio), pixelRatio, options: scaleOptions(options, pixelRatio) });
    } catch {
      // A broken motif only hides its drawings; the unit test checks that each SVG parses.
    }
  })).then(() => {}).finally(() => running.delete(key)); // the image cache skips what is done
  running.set(key, run);
  return run;
}

/** Adds image `id` from the cache to `map` (sync, for the missing image resolver); false if it is not cached. */
export function addEraImage(map, id) {
  const cached = images.get(id);
  if (!cached) return false;
  if (!map.hasImage(id)) map.addImage(id, cached.data, { ...cached.options, pixelRatio: cached.pixelRatio });
  return true;
}
