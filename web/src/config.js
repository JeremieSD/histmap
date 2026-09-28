// Constants and build-time settings (spec 5).

export const DATA_BASE = import.meta.env.VITE_DATA_BASE ?? './sample/';
// "none" = use the fallback base map for Earth (used by the Playwright tests).
export const EARTH_STYLE_URL = import.meta.env.VITE_EARTH_STYLE ?? 'https://tiles.openfreemap.org/styles/positron';
export const GLYPHS_URL = 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf';
export const MIN_YEAR = -2999; // 3000 BCE (astronomical numbering)
export const NO_LOWER_LIMIT = -1000000;
export const CURRENT_YEAR = new Date().getFullYear();
