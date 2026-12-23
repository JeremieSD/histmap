// The world map of world.json (scripts/briefings/world.mjs) as SVG text: Equal Earth, one path for each country. A small state
// also has a dot, or nobody would find it.
import { h } from './html.js';

/** The box of a path "M x y l dx dy ... z": [left, top, right, bottom]. */
export function pathBox(d) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const part of d.split('M').slice(1)) {
    const n = part.match(/-?\d+(?:\.\d+)?/g).map(Number);
    let x = 0;
    let y = 0;
    for (let i = 0; i < n.length; i += 2) {
      x += n[i]; y += n[i + 1];
      box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y);
    }
  }
  return box;
}

/** A dot of the same size at each scale: a line without a length, with round ends (CSS: non-scaling-stroke). */
const dot = ([x, y], colour, id) => h('path', { class: `dot ${colour}`, 'data-id': id, d: `M${x} ${y}h.01` });

/** The outlines of chosen countries, on top of the others: [[country, colour class]]. */
export const outlines = (world, chosen) => chosen.map(([id, colour]) => (world.dots[id] ? dot(world.dots[id], colour) : h('path', { class: colour, d: world.countries[id] })));

/** @param {{ world: object, view?: number[], classOf: (id: string) => string, label: string, chosen?: [string, string][], more?: object }} map */
export function worldMap({ world, view = [0, 0, world.w, world.h], classOf, label, chosen = [], more }) {
  return h(
    'svg', { class: 'world', viewBox: view.join(' '), role: 'img', 'aria-label': label },
    world.other && h('path', { class: 'none', d: world.other }),
    Object.entries(world.countries).map(([id, d]) => h('path', { class: classOf(id), 'data-id': id, d })),
    Object.entries(world.dots).map(([id, at]) => dot(at, classOf(id), id)),
    h('g', { class: 'chosen' }, outlines(world, chosen)),
    more,
  );
}

/** The box of a country in a view: that of its largest piece there, or of its dot. */
export function boxOf(world, id, [x, y, w, high] = [0, 0, world.w, world.h]) {
  const parts = (world.countries[id] ?? '').split('M').slice(1).map((d) => pathBox(`M${d}`))
    .map(([l, t, r, b]) => [Math.max(l, x), Math.max(t, y), Math.min(r, x + w), Math.min(b, y + high)]).filter(([l, t, r, b]) => r > l && b > t);
  const area = ([l, t, r, b]) => (r - l) * (b - t);
  if (parts.length) return parts.reduce((a, b) => (area(b) > area(a) ? b : a));
  const [a, b] = world.dots[id];
  return [a, b, a, b];
}

/** A view round some countries, `shape` = its width / its height. A country that is much larger than the others (Russia beside
 *  Ukraine) does not make the view larger. */
export function viewRound(world, ids, shape = 1.5) {
  const size = ([l, t, r, b]) => Math.max(r - l, b - t);
  const boxes = ids.map((id) => (world.countries[id] ? pathBox(world.countries[id]) : boxOf(world, id))).sort((a, b) => size(a) - size(b));
  const near = boxes.filter((b) => size(b) < 260 || size(b) < 5 * size(boxes[0]));
  const [l, t, r, b] = (near.length ? near : boxes).reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])]);
  const w = Math.min(world.w, Math.max((r - l) * 1.3, (b - t) * 1.3 * shape, 240));
  const high = w / shape;
  const inside = (v, max) => Math.min(Math.max(v, 0), Math.max(0, max));
  return [inside((l + r - w) / 2, world.w - w), inside((t + b - high) / 2, world.h - high), w, high].map(Math.round);
}

/** The world with only the countries of a view. */
export function cropWorld(world, [x, y, w, high]) {
  const seen = ([l, t, r, b]) => r >= x && l <= x + w && b >= y && t <= y + high;
  const keep = (list, boxOf) => Object.fromEntries(Object.entries(list).filter(([, v]) => seen(boxOf(v))));
  return { ...world, other: '', countries: keep(world.countries, pathBox), dots: keep(world.dots, ([a, b]) => [a, b, a, b]) };
}
