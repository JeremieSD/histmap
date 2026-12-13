// Which /data/ paths go to R2 (env.DATA): every .pmtiles file. Pages answers a Range request on a static asset
// with 200 and the whole file, so the app's range reads of PMTiles files need the Function.
// The deploy scripts (scripts/deploy/) use the same check, so a file that the Function refuses never goes to R2.
const SEGMENT = /^[A-Za-z0-9_.-]+$/;
export const MAX_SEGMENTS = 4;

/** True for path segments ['a', 'b.pmtiles'] of a key `<seg>(/<seg>)*.pmtiles` that R2 may serve. */
export function isR2Key(segments) {
  if (!Array.isArray(segments) || segments.length < 1 || segments.length > MAX_SEGMENTS) return false;
  for (const s of segments) {
    if (typeof s !== 'string' || !SEGMENT.test(s) || s === '.' || s === '..') return false;
  }
  return segments[segments.length - 1].endsWith('.pmtiles');
}
