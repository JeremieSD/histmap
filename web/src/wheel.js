// Spider wheel: markers that lie on top of each other fan out into a ring around the click point.
// Pure layout and selection here; the DOM part is in ui.js.

export const WHEEL_MAX = 32; // more than this: show "+N more — zoom in"
export const INNER_MAX = 12; // items in the inner ring
export const MIN_GAP = 26; // px between item centres
export const MIN_RADIUS = 48; // px from the click point

/** Unique items (by qid), most important first (then smaller qid), at most `max`. */
export function pickWheelItems(features, max = WHEEL_MAX) {
  const seen = new Set();
  const items = [];
  for (const feature of features) {
    const qid = feature.properties?.qid;
    if (qid === undefined || qid === null || seen.has(qid)) continue;
    seen.add(qid);
    items.push(feature);
  }
  items.sort((a, b) => (b.properties.i ?? 0) - (a.properties.i ?? 0) || a.properties.qid - b.properties.qid);
  return { items: items.slice(0, max), more: Math.max(0, items.length - max) };
}

/** Radius at which `n` points on a circle are `gap` apart (chord length). */
function ringRadius(n, gap) {
  return n < 2 ? 0 : gap / (2 * Math.sin(Math.PI / n));
}

function ring(n, radius, startDeg, ringIndex) {
  return Array.from({ length: n }, (_, k) => {
    const a = ((startDeg + (k * 360) / n) * Math.PI) / 180;
    return { x: radius * Math.cos(a), y: radius * Math.sin(a), ring: ringIndex };
  });
}

/**
 * Positions (px, relative to the click point) for `n` items: one ring up to INNER_MAX, then a
 * second ring outside it. The first item is at the top; the outer ring is turned by half a step.
 */
export function wheelLayout(n) {
  const inner = Math.min(n, INNER_MAX);
  const outer = n - inner;
  const r1 = Math.max(MIN_RADIUS, ringRadius(inner, MIN_GAP));
  const points = ring(inner, r1, -90, 0);
  if (outer > 0) {
    const r2 = Math.max(r1 + MIN_GAP, ringRadius(outer, MIN_GAP));
    points.push(...ring(outer, r2, -90 + 180 / Math.max(outer, 1), 1));
  }
  return points;
}
