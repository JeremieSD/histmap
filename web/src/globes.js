// The site's globe list: globes.json (data) merged with the site's base map config (spec 5.1).
import { DATA_BASE, EARTH_STYLE_URL } from './config.js';

// Plan C adds raster base maps for other bodies. Missing entries use the fallback base map.
export const GLOBE_CONFIG = {
  earth: { basemap: { kind: 'style', url: EARTH_STYLE_URL } },
};

function basemapOf(slug, config) {
  const b = config[slug]?.basemap;
  if (!b || (b.kind === 'style' && b.url === 'none')) return { kind: 'fallback' };
  return b;
}

export function mergeGlobes(entries, baseHref, config = GLOBE_CONFIG, dataBase = DATA_BASE) {
  const base = new URL(dataBase, baseHref);
  const globes = entries.map((e) => ({
    slug: e.slug,
    name: e.name,
    qid: e.qid,
    count: e.count,
    url: new URL(e.file, base).href,
    basemap: basemapOf(e.slug, config),
  }));
  if (!globes.some((g) => g.slug === 'earth')) {
    globes.unshift({ slug: 'earth', name: 'Earth', qid: 2, count: 0, url: null, basemap: basemapOf('earth', config) });
  }
  return globes;
}
