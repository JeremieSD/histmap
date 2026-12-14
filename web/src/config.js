// Constants and build-time settings (spec 5).

export const DATA_BASE = import.meta.env.VITE_DATA_BASE ?? './sample/';
// "atlas" = the site's own Earth style; "none" = fallback grid (e2e tests); any URL = that style.
export const EARTH_STYLE_URL = import.meta.env.VITE_EARTH_STYLE ?? 'atlas';
// The search API root (e.g. "/api"); empty = the static search.json (Earth only).
export const SEARCH_API = import.meta.env.VITE_SEARCH_API ?? '';
// The data version, sent to the API as v= (a cache key for a new data set).
export const DATA_VERSION = import.meta.env.VITE_DATA_VERSION ?? '';
export const BASEMAP_BASE =import.meta.env.VITE_BASEMAP_BASE ?? './sample/basemaps/';
export const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const MIN_YEAR = -2999; // 3000 BCE (astronomical numbering)
export const NO_LOWER_LIMIT = -1000000;
export const CURRENT_YEAR = new Date().getFullYear();
