// The small maps of the histories: who held the land of today's country (points on it), and the picture of a year as SVG
// paths. A polygon here is { name, ruler, year, rings, box }, in degrees.
import { identityColourOf } from '../../../src/era-styles/identity.js';
import { labelOf } from './names.mjs';

export const boxOf = (ring) => ring.reduce(([a, b, c, d], [x, y]) => [Math.min(a, x), Math.min(b, y), Math.max(c, x), Math.max(d, y)], [Infinity, Infinity, -Infinity, -Infinity]);

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export const contains = ({ rings, box }, x, y) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3] && inRing(x, y, rings[0]) && !rings.slice(1).some((hole) => inRing(x, y, hole));

const RAD = Math.PI / 180;
/** Lambert's equal-area projection around a point, in kilometres. The other side of the Earth gets far away. */
export function projectionAt(lat0, lon0) {
  const [s0, c0] = [Math.sin(lat0 * RAD), Math.cos(lat0 * RAD)];
  return ([lon, lat]) => {
    const [s, c, d] = [Math.sin(lat * RAD), Math.cos(lat * RAD), (lon - lon0) * RAD];
    const k = Math.sqrt(2 / Math.max(1e-6, 1 + s0 * s + c0 * c * Math.cos(d))) * 6371;
    return [k * c * Math.sin(d), -k * (c0 * s - s0 * c * Math.cos(d))];
  };
}
const areaOf = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * y; }, 0) / 2);

/** The part of a country that a small map shows: the polygon with the main place of the country (Denmark is not
 *  Greenland), or else the largest one, and all that is near it. A large part can be farther away: Malaysia has two.
 *  -> { project, centre [lat, lon], polygons, box (km) } */
export function mainPart(polygons, at) {
  const size = (p) => { const [w, s, e, n] = p.box; return areaOf(p.rings[0]) * Math.cos(((s + n) / 2) * RAD) + (e - w) * 1e-9; };
  const isMain = (p) => contains(p, at[1], at[0]);
  const [largest, ...others] = [...polygons].sort((a, b) => isMain(b) - isMain(a) || size(b) - size(a));
  const centre = largest ? [(largest.box[1] + largest.box[3]) / 2, (largest.box[0] + largest.box[2]) / 2] : at;
  const project = projectionAt(...centre);
  if (!largest) return { project, centre, polygons: [], box: [0, 0, 0, 0] };
  const boxIn = (p) => boxOf(p.rings[0].map(project));
  let box = boxIn(largest);
  const near = [largest];
  const large = 0.05 * polygons.reduce((sum, p) => sum + size(p), 0);
  let rest = others.map((p) => ({ p, b: boxIn(p) }));
  for (let grew = true; grew;) {
    grew = false;
    const across = Math.max(box[2] - box[0], box[3] - box[1]);
    const next = [];
    for (const o of rest) {
      const gap = Math.max(o.b[0] - box[2], box[0] - o.b[2], o.b[1] - box[3], box[1] - o.b[3]);
      // 130 km: from one island of a small state to the next one.
      if (gap > Math.max(130, across * (size(o.p) > large ? 1 : 0.35))) { next.push(o); continue; }
      near.push(o.p);
      box = [Math.min(box[0], o.b[0]), Math.min(box[1], o.b[1]), Math.max(box[2], o.b[2]), Math.max(box[3], o.b[3])];
      grew = true;
    }
    rest = next;
  }
  return { project, centre, polygons: near, box };
}

/** About `n` points spread over the polygons, as [lon, lat]. */
export function pointsIn(polygons, n = 150) {
  const boxes = polygons.map((p) => p.box);
  const total = polygons.reduce((sum, p) => sum + areaOf(p.rings[0]) * Math.cos(((p.box[1] + p.box[3]) / 2) * RAD), 0);
  const step = Math.sqrt(total / n);
  const out = [];
  polygons.forEach((p, i) => {
    const [w, s, e, north] = boxes[i];
    for (let y = s + step / 2; y < north; y += step) {
      const dx = step / Math.max(0.1, Math.cos(y * RAD));
      for (let x = w + dx / 2; x < e; x += dx) if (contains(p, x, y)) out.push([x, y]);
    }
  });
  // A small island can be between the points.
  return out.length ? out : polygons.slice(0, 1).map((p) => [(p.box[0] + p.box[2]) / 2, (p.box[1] + p.box[3]) / 2]);
}

const PAD = 60; // map units outside the picture that a polygon keeps, so that its cut edge does not show
/** Cuts a ring to a box (Sutherland-Hodgman). */
export function clip(ring, [x0, y0, x1, y1]) {
  let points = ring;
  for (const [axis, limit, keep] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]]) {
    const out = [];
    for (let i = 0; i < points.length; i++) {
      const [a, b] = [points[(i + points.length - 1) % points.length], points[i]];
      const [inA, inB] = [a, b].map((p) => (p[axis] - limit) * keep >= 0);
      if (inA !== inB) { const t = (limit - a[axis]) / (b[axis] - a[axis]); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
      if (inB) out.push(b);
    }
    points = out;
    if (!points.length) return [];
  }
  return points;
}

/** The picture of a small map: 240 x 180 units; its paths are in half units (viewBox 0 0 480 360). */
export const FRAME = { w: 240, h: 180 };
const IN_FRAME = [0, 0, FRAME.w, FRAME.h];

/** km -> units of the picture, `km` wide, with the middle of the box in its middle. */
function viewOf([x0, y0, x1, y1], km) {
  const scale = FRAME.w / km;
  return ([x, y]) => [(x - (x0 + x1) / 2) * scale + FRAME.w / 2, (y - (y0 + y1) / 2) * scale + FRAME.h / 2];
}

/** The view of a country: [lon, lat] -> units of its small maps, and the states of a year that can be in them.
 *  The country has a bit more than half of the width; round a small island the picture gets wider until it has land. */
export function smallView(polygonsOfCountry, at, everywhere) {
  const part = mainPart(polygonsOfCountry, at);
  const { box, project } = part;
  // The other side of the Earth turns inside out in this projection.
  const [lat, lon] = part.centre;
  const far = [lon > 0 ? lon - 180 : lon + 180, -lat];
  const [s0, c0] = [Math.sin(lat * RAD), Math.cos(lat * RAD)];
  const onThisSide = (p) => p.rings[0].some(([x, y]) => s0 * Math.sin(y * RAD) + c0 * Math.cos(y * RAD) * Math.cos((x - lon) * RAD) > 0);
  const near = (polygons) => polygons.filter((p) => Number.isFinite(p.box[0]) && onThisSide(p) && !contains(p, ...far));
  const least = Math.max((box[2] - box[0]) / 0.6, ((box[3] - box[1]) / 0.6) * (FRAME.w / FRAME.h));
  const landIn = (km) => {
    const view = viewOf(box, km);
    return near(everywhere).reduce((sum, p) => { const c = clip(p.rings[0].map((q) => view(project(q))), IN_FRAME); return sum + (c.length > 2 ? areaOf(c) : 0); }, 0) / (FRAME.w * FRAME.h);
  };
  const km = [500, 900, 1600, 2800].find((w) => w >= least && landIn(w) > 0.04) ?? Math.max(least, 4000);
  const view = viewOf(box, least > 500 ? least : km);
  return { part, near, toView: (p) => view(project(p)) };
}

/** Rings as an SVG path: cut to the picture, points nearer than `least` units left out, whole half units. */
export function pathOf(polygons, toView, least, smallest) {
  let d = '';
  for (const { rings } of polygons) {
    for (const ring of rings) {
      const points = clip(ring.map(toView), [-PAD, -PAD, FRAME.w + PAD, FRAME.h + PAD]);
      if (points.length < 3 || areaOf(points) < smallest) continue;
      if (clip(points, IN_FRAME).length < 3) continue;
      const kept = [];
      for (const p of points) if (!kept.length || Math.hypot(p[0] - kept.at(-1)[0], p[1] - kept.at(-1)[1]) >= least) kept.push(p);
      if (kept.length < 3) continue;
      // Relative steps are short to write.
      let [px, py] = kept[0].map((v) => Math.round(v * 2));
      d += `M${px} ${py}l`;
      d += kept.slice(1).map(([x, y]) => { const [qx, qy] = [Math.round(x * 2), Math.round(y * 2)]; const step = `${qx - px} ${qy - py}`; [px, py] = [qx, qy]; return step; }).join(' ').replace(/ -/g, '-');
      d += 'z';
    }
  }
  return d;
}

const RING = 18; // half units: a country that is smaller gets a ring round it
/** The outline of today's country, one for all its small maps. */
export function outlineOf({ part, toView }) {
  // Atolls (the Maldives) are smaller than a point, one by one.
  const d = pathOf(part.polygons, toView, 1, 0.8) || pathOf(part.polygons, toView, 0, 0);
  const n = part.polygons.flatMap((p) => p.rings[0].map(toView));
  const size = n.length ? Math.max(...[0, 1].map((k) => Math.max(...n.map((p) => p[k])) - Math.min(...n.map((p) => p[k])))) : 0;
  return size * 2 > RING ? d : `${d}M${FRAME.w - RING} ${FRAME.h}a${RING} ${RING} 0 1 0 ${2 * RING} 0a${RING} ${RING} 0 1 0 ${-2 * RING} 0z`;
}

/** The small map of a year: { land (states with no name), states: [{ d, colour, label }] }; `polygons` = polygonsIn(year). */
export function smallMap({ part, near, toView }, polygons) {
  const { box, project } = part;
  // The islands of a small country stay, also when they are only a dot.
  const isOwn = (p) => { const [x, y] = project([(p.box[0] + p.box[2]) / 2, (p.box[1] + p.box[3]) / 2]); return x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]; };
  const groups = new Map(); // one path for each state: two states with one colour need the line between them
  for (const p of near(polygons)) {
    const label = labelOf(p) ?? '';
    const g = groups.get(label) ?? { label, colour: label && identityColourOf(p), list: [] };
    g.list.push(p);
    groups.set(label, g);
  }
  const states = [];
  let land = '';
  for (const { label, colour, list } of groups.values()) {
    const d = pathOf(list, toView, 2, 3) || pathOf(list.filter(isOwn), toView, 0.5, 0);
    if (d && colour) states.push({ d, colour, label }); else land += d;
  }
  return { land, states };
}
