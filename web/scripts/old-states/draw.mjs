// The small map of an old state: its land in one year, its neighbours with their names, and the borders of today in it.
import polylabel from 'polylabel';
import { oldStateAt } from '../../src/countries/old-states.js';
import { countriesToday, polygonsIn } from '../briefings/history/areas.mjs';
import { labelOf } from '../briefings/history/names.mjs';
import { FRAME, clip, contains, outlineOf, pathOf, smallMap, smallView } from '../briefings/history/small-map.mjs';
import { namesOf } from './list.mjs';

const names = namesOf();
const middle = (p) => ({ lon: (p.box[0] + p.box[2]) / 2, lat: (p.box[1] + p.box[3]) / 2 });
const isOf = (state) => (p) => oldStateAt(names, { name: p.name, year: p.year, ...middle(p) })?.page === `state/${state.id}`;
const cache = new Map();
const kept = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };

const PICTURE = [0, 0, FRAME.w, FRAME.h];
const ringArea = (ring) => Math.abs(ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * y; }, 0) / 2);
/** Names on the map, in half units: [text, x, y, size]. The large areas first; a name stays away when it has no room. */
function labelsOf({ near, toView }, polygons, own, name) {
  const largest = new Map(); // label -> its largest piece in the picture
  const single = new Set(own.map(labelOf)).size === 1; // one name in the border data: the page has a better one
  for (const p of near(polygons)) {
    const isOwn = own.includes(p);
    const label = isOwn && single ? name : labelOf(p);
    if (!label) continue;
    const ring = clip(p.rings[0].map(toView), PICTURE);
    if (ring.length < 3) continue;
    const area = ringArea(ring);
    if (area > (largest.get(label)?.area ?? 0)) largest.set(label, { ring, area, isOwn });
  }
  const placed = [];
  const out = [];
  for (const [label, { ring, area, isOwn }] of [...largest].sort((a, b) => b[1].isOwn - a[1].isOwn || b[1].area - a[1].area)) {
    if (!isOwn && area < FRAME.w * FRAME.h * 0.012) continue;
    const short = label.replace(/ \(.*\)$/, '');
    const [x, y] = polylabel([[...ring, ring[0]]], 1);
    const xs = ring.map((p) => p[0]);
    const wide = Math.max(...xs) - Math.min(...xs);
    const size = [isOwn ? 11 : 9, 7.5].find((s) => short.length * s * 0.47 <= wide * (isOwn ? 2 : 1.1));
    if (!size) continue;
    const half = (short.length * size * 0.47) / 2;
    const at = { x: Math.min(Math.max(x, half + 3), FRAME.w - half - 3), y: Math.min(Math.max(y, size), FRAME.h - 4) };
    if (placed.some((q) => Math.abs(q.x - at.x) < q.half + half + 3 && Math.abs(q.y - at.y) < (q.size + size) * 0.6)) continue;
    placed.push({ ...at, half, size });
    out.push([short, Math.round(at.x * 2), Math.round((at.y + size * 0.33) * 2), size * 2, isOwn ? 1 : 0]);
  }
  return out;
}

export function mapOf(state, year) {
  const polygons = kept(year, () => polygonsIn(year));
  const own = polygons.filter(isOf(state));
  if (!own.length) throw new Error(`no land in ${year}`);
  const size = (p) => (p.box[2] - p.box[0]) * (p.box[3] - p.box[1]) * Math.cos((middle(p).lat * Math.PI) / 180);
  const main = [...own].sort((a, b) => size(b) - size(a))[0];
  const inside = [[middle(main).lat, middle(main).lon]].find(([lat, lon]) => contains(main, lon, lat)) ?? [main.rings[0][0][1], main.rings[0][0][0]];
  const view = smallView(own, inside, polygons);
  const { land, states } = smallMap(view, polygons);
  const today = [...kept('today', countriesToday).values()].flat();
  const { box, centre } = view.part;
  const km = Math.max(box[2] - box[0], (box[3] - box[1]) * 1.4, 150);
  return {
    year, own: outlineOf(view), land, states: states.map((s) => [s.label, s.colour, s.d]),
    today: pathOf(view.near(today), view.toView, 2, 3), labels: labelsOf(view, polygons, own, state.name),
    at: [Number(centre[0].toFixed(1)), Number(centre[1].toFixed(1)), Number(Math.min(6, Math.max(1.5, Math.log2(46_963 / km))).toFixed(1))],
  };
}
