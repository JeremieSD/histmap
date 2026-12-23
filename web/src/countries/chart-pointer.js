// A pointer on a line chart shows the values of the nearest year. One listener for all charts of the page, also for charts
// that come later.
import { BOX } from './charts.js';

const parsed = new WeakMap();
const dataOf = (svg) => { if (!parsed.has(svg)) parsed.set(svg, JSON.parse(svg.dataset.chart)); return parsed.get(svg); };

function show(svg, clientX) {
  const { years, now, x, series } = dataOf(svg);
  const r = svg.getBoundingClientRect();
  const at = ((clientX - r.left) / r.width) * (BOX.w + 2) - 1;
  const i = x.reduce((best, p, n) => (Math.abs(p - at) < Math.abs(x[best] - at) ? n : best), 0);
  const pointer = svg.querySelector('.pointer');
  pointer.setAttribute('visibility', 'visible');
  pointer.setAttribute('transform', `translate(${x[i]} 0)`);
  pointer.querySelectorAll('circle').forEach((c, k) => c.setAttribute('cy', series[k].y[i]));
  svg.closest('figure').querySelector('.reading').textContent = `${years[i]}: ${series.map((s) => (s.name ? `${s.name} ${s.text[i]}` : s.text[i])).join(', ')}${years[i] > now ? ' (projection)' : ''}`;
}
function hide(svg) {
  svg.querySelector('.pointer').setAttribute('visibility', 'hidden');
  const reading = svg.closest('figure').querySelector('.reading');
  reading.textContent = reading.dataset.note;
}

export function watchCharts(root) {
  let current = null;
  const move = (e) => {
    const svg = e.target.closest?.('svg[data-chart]') ?? null;
    if (current && current !== svg) hide(current);
    current = svg;
    if (svg) show(svg, e.clientX);
  };
  root.addEventListener('pointermove', move);
  root.addEventListener('pointerdown', move);
  root.addEventListener('pointerleave', () => { if (current) hide(current); current = null; });
}
