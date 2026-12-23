// The world map of the Countries tab: npm run briefings:world -> public/briefings/world.json
//   { w, h, countries: { id: path }, other: path of the land with no page, dots: { id: [x, y] }, views: { region: [x, y, w, h] } }
// Equal Earth projection: a country has its true share of the area. The paths have whole units on a grid of 4000 across, so
// two neighbours keep one common border.
import { writeFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import clip from 'polygon-clipping';
import { COUNTRY_LIST } from './countries.mjs';
import { countriesOfNaturalEarth } from './natural-earth.mjs';

const W = 4000;
const CUT = -169; // the map ends in the Bering Strait, so that Russia stays in one piece
const MIDDLE = CUT + 180;
const [SOUTH, NORTH] = [-56.5, 83.7];
const DOT = 13; // units: a smaller country gets a dot

const RAD = Math.PI / 180;
const [A1, A2, A3, A4] = [1.340264, -0.081106, 0.000893, 0.003796];
function equalEarth([lon, lat]) {
  const t = Math.asin((Math.sqrt(3) / 2) * Math.sin(lat * RAD));
  const t2 = t * t;
  const t6 = t2 ** 3;
  return [(2 * Math.sqrt(3) * (lon - MIDDLE) * RAD * Math.cos(t)) / (3 * (9 * A4 * t6 * t2 + 7 * A3 * t6 + 3 * A2 * t2 + A1)), t * (A4 * t6 * t2 + A3 * t6 + A2 * t2 + A1)];
}
const half = equalEarth([CUT + 360, 0])[0];
const scale = W / (2 * half);
const top = equalEarth([0, NORTH])[1];
const H = Math.ceil((top - equalEarth([0, SOUTH])[1]) * scale);
const toMap = (p) => { const [x, y] = equalEarth(p); return [(x + half) * scale, (top - y) * scale]; };

/** Land on the far side of the cut goes to the other end of the map, and joins the land there. */
const turn = (polygons) => {
  const moved = polygons.map((p) => { const far = p[0].every(([x]) => x < CUT + 1e-6); return [far, p.map((r) => r.map(([x, y]) => [far ? x + 360 : x, y]))]; });
  const far = moved.filter(([f]) => f).map(([, p]) => p);
  const near = moved.filter(([f]) => !f).map(([, p]) => p);
  return far.length && near.some((p) => p[0].some(([x]) => x > 179.99)) ? clip.union(near, far) : [...near, ...far];
};

const areaOf = (r) => r.reduce((s, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]; return s + x * v - u * y; }, 0) / 2;
/** Rings on the grid: equal neighbours and points on a straight line are left out. */
function onGrid(ring) {
  const list = [];
  for (const p of ring) { const q = toMap(p).map(Math.round); if (!list.length || q[0] !== list.at(-1)[0] || q[1] !== list.at(-1)[1]) list.push(q); }
  if (list.length > 1 && list[0][0] === list.at(-1)[0] && list[0][1] === list.at(-1)[1]) list.pop();
  return list.filter((p, i) => { const [a, b] = [list[(i + list.length - 1) % list.length], list[(i + 1) % list.length]]; return (p[0] - a[0]) * (b[1] - p[1]) !== (p[1] - a[1]) * (b[0] - p[0]); });
}
function pathOf(rings) {
  let d = '';
  for (const r of rings) {
    let [px, py] = r[0];
    d += `M${px} ${py}l${r.slice(1).map(([x, y]) => { const s = `${x - px} ${y - py}`; [px, py] = [x, y]; return s; }).join(' ').replace(/ -/g, '-')}z`;
  }
  return d;
}
const ringsOf = (polygons, least) => polygons.flatMap((p) => p.map(onGrid)).filter((r) => r.length > 2 && Math.abs(areaOf(r)) >= least);

const { of, other } = await countriesOfNaturalEarth(COUNTRY_LIST.map((c) => c.iso3));
const figures = JSON.parse(readFileSync(new URL('../../public/briefings/figures.json', import.meta.url), 'utf8')).countries;
const countries = {};
const dots = {};
for (const { id, iso3 } of COUNTRY_LIST) {
  const polygons = turn(of(iso3));
  const rings = ringsOf(polygons, 5);
  countries[id] = pathOf(rings);
  const [lat, lon] = figures[id].at;
  const area = rings.reduce((s, r) => s + Math.abs(areaOf(r)), 0);
  if (area < DOT * DOT) dots[id] = toMap([lon < CUT ? lon + 360 : lon, lat]).map(Math.round);
}
/** The part of the map for each region, as [west, south, east, north]. */
const REGIONS = {
  Europe: [-24, 34.5, 42, 71], 'Middle East and North Africa': [-17, 11, 63, 42.5], 'Sub-Saharan Africa': [-26, -35.5, 59, 26],
  'Central and South Asia': [41, -2, 98, 55.5], 'East and South-East Asia': [86, -11.5, 147, 54], Oceania: [111, -48, 191, 21],
  'North America and the Caribbean': [-168, 6, -52, 74], 'South America': [-82, -56, -34, 13.5],
};
const views = Object.fromEntries(Object.entries(REGIONS).map(([name, [w, s, e, n]]) => {
  if (!COUNTRY_LIST.some((c) => c.region === name)) throw new Error(`no region ${name}`);
  const edge = [];
  for (let k = 0; k <= 20; k++) for (const p of [[w + ((e - w) * k) / 20, s], [w + ((e - w) * k) / 20, n], [w, s + ((n - s) * k) / 20], [e, s + ((n - s) * k) / 20]]) edge.push(toMap(p));
  const [x0, y0, x1, y1] = [Math.min(...edge.map((p) => p[0])), Math.min(...edge.map((p) => p[1])), Math.max(...edge.map((p) => p[0])), Math.max(...edge.map((p) => p[1]))].map(Math.round);
  return [name, [x0, y0, x1 - x0, y1 - y0]];
}));
for (const c of COUNTRY_LIST) if (!views[c.region]) throw new Error(`no view for ${c.region}`);
const world = { w: W, h: H, source: { title: 'Natural Earth', url: 'https://www.naturalearthdata.com/' }, countries, other: pathOf(ringsOf(turn(other), 6)), dots, views };
const file = fileURLToPath(new URL('../../public/briefings/world.json', import.meta.url));
writeFileSync(file, `{"w": ${W}, "h": ${H}, "source": ${JSON.stringify(world.source)},\n"views": ${JSON.stringify(views)},\n"dots": ${JSON.stringify(dots)},\n"other": ${JSON.stringify(world.other)},\n"countries": {\n${Object.entries(countries).map(([id, d]) => `${JSON.stringify(id)}: ${JSON.stringify(d)}`).join(',\n')}\n}}\n`);
console.log(`world.json: ${W} x ${H}, ${Object.keys(countries).length} countries, ${Object.keys(dots).length} dots, ${Math.round(JSON.stringify(world).length / 1000)} kB`);
