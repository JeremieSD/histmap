// URL hash state (spec 5.5). Bad values are ignored and replaced by defaults, one by one.
import { CURRENT_YEAR, MIN_YEAR } from './config.js';

export function defaultState(groupCount) {
  return {
    globe: 'earth',
    lat: 20,
    lon: 0,
    z: 1.5,
    from: MIN_YEAR,
    to: CURRENT_YEAR,
    groups: Array.from({ length: groupCount }, (_, i) => i),
    undated: true,
  };
}

function num(text, min, max) {
  if (text === null || text.trim() === '') return undefined;
  const v = Number(text);
  return Number.isFinite(v) && v >= min && v <= max ? v : undefined;
}

function int(text) {
  return /^-?\d+$/.test(text) ? Number(text) : undefined;
}

export function parseHash(hash, defaults, knownGlobes, groupCount) {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const s = { ...defaults, groups: [...defaults.groups] };

  const globe = p.get('globe');
  if (globe !== null && knownGlobes.includes(globe)) s.globe = globe;

  s.lat = num(p.get('lat'), -85, 85) ?? s.lat;
  s.lon = num(p.get('lon'), -180, 180) ?? s.lon;
  s.z = num(p.get('z'), 0, 22) ?? s.z;

  const y = p.get('y');
  if (y !== null) {
    const parts = y.split(',').map(int);
    const [from, to] = parts;
    if (parts.length === 2 && from !== undefined && to !== undefined
        && from >= MIN_YEAR && to <= CURRENT_YEAR && from <= to) {
      s.from = from;
      s.to = to;
    }
  }

  const g = p.get('g');
  if (g !== null) {
    const list = g === '' ? [] : g.split(',').map(int);
    if (list.every((i) => i !== undefined && i >= 0 && i < groupCount)) s.groups = list;
  }

  const u = p.get('u');
  if (u === '0' || u === '1') s.undated = u === '1';
  if (p.get('f') === '1') s.future = true;

  // The item in the info panel (a Wikidata number: "Q42" or "42").
  const item = /^Q?(\d{1,12})$/.exec(p.get('item') ?? '');
  if (item && Number(item[1]) > 0) s.item = Number(item[1]);
  return s;
}

export function formatHash(s) {
  return `#globe=${s.globe}&lat=${s.lat.toFixed(4)}&lon=${s.lon.toFixed(4)}&z=${s.z.toFixed(2)}`
    + `&y=${s.from},${s.to}&g=${s.groups.join(',')}&u=${s.undated ? 1 : 0}${s.future ? '&f=1' : ''}`
    + `${Number.isInteger(s.item) ? `&item=Q${s.item}` : ''}`;
}
