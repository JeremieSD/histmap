// Non-linear time slider (spec 5.3): slider position 0..SLIDER_MAX ↔ year.
import { CURRENT_YEAR, MIN_YEAR } from './config.js';
import { formatYear } from './years.js';

export const SLIDER_MAX = 1000;

/** Piecewise-linear anchors [position, year]. Recent centuries get more space. */
export function anchors(current = CURRENT_YEAR) {
  return [
    [0, MIN_YEAR],
    [150, -500],
    [300, 500],
    [450, 1000],
    [600, 1500],
    [750, 1800],
    [850, 1900],
    [SLIDER_MAX, current],
  ];
}

export function yearAt(pos, current = CURRENT_YEAR) {
  const a = anchors(current);
  const p = Math.min(SLIDER_MAX, Math.max(0, pos));
  for (let i = 1; i < a.length; i++) {
    const [p0, y0] = a[i - 1];
    const [p1, y1] = a[i];
    if (p <= p1) return Math.round(y0 + ((y1 - y0) * (p - p0)) / (p1 - p0));
  }
  return a[a.length - 1][1];
}

export function posOf(year, current = CURRENT_YEAR) {
  const a = anchors(current);
  const y = Math.min(a[a.length - 1][1], Math.max(a[0][1], year));
  for (let i = 1; i < a.length; i++) {
    const [p0, y0] = a[i - 1];
    const [p1, y1] = a[i];
    if (y <= y1) return Math.round(p0 + ((p1 - p0) * (y - y0)) / (y1 - y0));
  }
  return SLIDER_MAX;
}

/** The two handles can cross; the range is always [smaller, larger]. */
export function normalizeRange(a, b) {
  return a <= b ? [a, b] : [b, a];
}

const ERA_BOUNDARIES = [-499, 500, 1000, 1500, 1800, 1900, 1950];

/** Tick marks for the slider: the era boundaries of spec 4.3. */
export function eraTicks(current = CURRENT_YEAR) {
  // The 1950 label is too close to 1900; CSS shows only its tick line.
  return ERA_BOUNDARIES.map((y) => ({ pos: posOf(y, current), label: formatYear(y), minor: y === 1950 }));
}

/** Era shortcuts under the slider. The ranges touch, so together they cover the slider. */
export function eraPresets(current = CURRENT_YEAR) {
  return [
    { id: 'antiquity', label: 'Antiquity', from: MIN_YEAR, to: 499 },
    { id: 'middle-ages', label: 'Middle Ages', from: 500, to: 1499 },
    { id: 'early-modern', label: 'Early modern', from: 1500, to: 1799 },
    { id: '19th', label: '19th c.', from: 1800, to: 1899 },
    { id: '20th', label: '20th c.', from: 1900, to: 1999 },
    { id: 'today', label: 'Today', from: 2000, to: current },
    { id: 'all', label: 'All', from: MIN_YEAR, to: current },
  ];
}
export const ERA_PRESETS = eraPresets(2026);

/** The preset whose range is exactly [from, to], or null. */
export function presetFor(from, to, current = CURRENT_YEAR) {
  return eraPresets(current).find((p) => p.from === from && p.to === to)?.id ?? null;
}
