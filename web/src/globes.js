// The site's globe list: globes.json (data) merged with the site's base map config (spec 5.1, 5.2).
import { BASEMAP_BASE, DATA_BASE, EARTH_STYLE_URL } from './config.js';

// Attributions: scripts/basemaps/sources.json.
const USGS = {
  moon: 'Moon: NASA/GSFC/ASU LRO LROC WAC, USGS Astrogeology (public domain)',
  mars: 'Mars: NASA Viking, USGS Astrogeology (public domain)',
  mercury: 'Mercury: NASA/JHUAPL/CIW MESSENGER MDIS, USGS Astrogeology (public domain)',
  venus: 'Venus: NASA Magellan, USGS Astrogeology (public domain)',
  io: 'Io: NASA Galileo SSI and Voyager, USGS Astrogeology (public domain)',
  europa: 'Europa: NASA Voyager and Galileo SSI, USGS Astrogeology (public domain)',
  ganymede: 'Ganymede: NASA Voyager and Galileo SSI, USGS Astrogeology (public domain)',
  callisto: 'Callisto: NASA Voyager and Galileo SSI, USGS Astrogeology (public domain)',
  titan: 'Titan: NASA/JPL/SSI Cassini ISS, USGS Astrogeology (public domain)',
  enceladus: 'Enceladus: NASA/JPL/SSI Cassini ISS, USGS Astrogeology (public domain)',
  pluto: 'Pluto: NASA/JHUAPL/SwRI New Horizons, USGS Astrogeology (public domain)',
  ceres: 'Ceres: NASA/JPL/DLR Dawn FC, USGS Astrogeology (public domain)',
  vesta: 'Vesta: NASA/JPL/DLR Dawn FC, USGS Astrogeology (public domain)',
};

function earthBasemap(url) {
  if (url === 'none') return { kind: 'fallback' };
  if (url === 'atlas') return { kind: 'atlas' };
  return { kind: 'style', url };
}

export const GLOBE_CONFIG = {
  earth: { basemap: earthBasemap(EARTH_STYLE_URL) },
  ...Object.fromEntries(Object.entries(USGS).map(([slug, attribution]) => [
    slug, { basemap: { kind: 'raster', file: `${slug}.pmtiles`, attribution } },
  ])),
};

function basemapOf(slug, config, basemapBase, baseHref) {
  const b = config[slug]?.basemap;
  if (!b || (b.kind === 'style' && b.url === 'none')) return { kind: 'fallback' };
  if (b.kind === 'raster') return { ...b, url: new URL(b.file, new URL(basemapBase, baseHref)).href };
  return b;
}

export function mergeGlobes(entries, baseHref, config = GLOBE_CONFIG, dataBase = DATA_BASE, basemapBase = BASEMAP_BASE) {
  const base = new URL(dataBase, baseHref);
  const globes = entries.map((e) => ({
    slug: e.slug,
    name: e.name,
    qid: e.qid,
    count: e.count,
    url: new URL(e.file, base).href,
    basemap: basemapOf(e.slug, config, basemapBase, baseHref),
  }));
  if (!globes.some((g) => g.slug === 'earth')) {
    globes.unshift({ slug: 'earth', name: 'Earth', qid: 2, count: 0, url: null, basemap: basemapOf('earth', config, basemapBase, baseHref) });
  }
  return globes;
}
