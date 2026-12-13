// Files above the 25 MiB Pages limit; served from R2 (env.DATA) by functions/data/[[path]].js.
// Single source of truth: also used by the deploy script and the _routes.json test.
export const LARGE_FILES = [
  'earth.pmtiles',
  'basemaps/mercury.pmtiles',
  'basemaps/moon.pmtiles',
  'basemaps/venus.pmtiles',
  'basemaps/ganymede.pmtiles',
  'basemaps/europa.pmtiles',
];
