// Line charts as SVG text. The values that a pointer shows are in `data-chart`; chart-pointer.js reads them.
import { axisEnd, linePoints } from './model.js';
import { h } from './html.js';

export const BOX = { w: 300, h: 130 };

/** Lines from 1950 to 2100: solid to this year, dotted for the projection.
 *  @param {{ title: string, note: string, years: number[], now: number, unit?: string, mark?: { v: number, text: string },
 *    series: { name?: string, slot?: number, values: number[] }[], format: (v: number, axis?: boolean) => string }} chart
 *  One line has the name of the chart; two or more have their own names, at their ends and in the list under the title. */
export function lineChart({ title, note, years, series, now, format, unit, mark }) {
  const high = axisEnd(Math.max(...series.flatMap((s) => s.values), mark?.v ?? 0));
  const xOf = (year) => ((year - years[0]) / (years.at(-1) - years[0])) * BOX.w;
  const yOf = (v) => BOX.h - (v / high) * BOX.h;
  const path = (list) => `M${list.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
  const last = years.findLastIndex((y) => y <= now);
  const lines = series.map((s) => ({ ...s, points: linePoints(years, s.values, { ...BOX, low: 0, high }) }));
  const colour = (s) => (s.slot === undefined ? null : `--line: var(--series-${s.slot + 1})`);
  const inWords = (s) => `${s.name ? `${s.name} ` : ''}${format(s.values[0])} in ${years[0]}, ${format(s.values[last])} in ${years[last]}, ${format(s.values.at(-1))} in ${years.at(-1)}`;
  const data = { years, now, x: years.map((y) => Number(xOf(y).toFixed(1))), series: lines.map((s) => ({ name: s.name, y: s.points.map(([, y]) => Number(y.toFixed(1))), text: s.values.map((v) => format(v)) })) };
  return h(
    'figure', { class: 'line' },
    h('figcaption', {}, h('strong', {}, title), h('span', { class: 'reading', 'data-note': note }, note)),
    h(
      'svg', { viewBox: `-1 -16 ${BOX.w + 2} ${BOX.h + 40}`, role: 'img', 'aria-label': `${title}: ${series.map(inWords).join('; ')}`, 'data-chart': JSON.stringify(data) },
      h('rect', { class: 'ahead', x: xOf(now).toFixed(1), y: 0, width: (BOX.w - xOf(now)).toFixed(1), height: BOX.h }),
      [0, high].map((v) => h('line', { class: 'grid', x1: 0, x2: BOX.w, y1: yOf(v), y2: yOf(v) })),
      h('text', { x: 0, y: -4, class: 'tick' }, `${format(high, true)}${unit ? ` ${unit}` : ''}`),
      mark && [h('line', { class: 'mark', x1: 0, x2: BOX.w, y1: yOf(mark.v).toFixed(1), y2: yOf(mark.v).toFixed(1) }), h('text', { class: 'tick', x: 0, y: (yOf(mark.v) - 4).toFixed(1) }, mark.text)],
      lines.map((s) => h('g', { style: colour(s) }, h('path', { class: 'past', d: path(s.points.slice(0, last + 1)) }), h('path', { class: 'projection', d: path(s.points.slice(last)) }))),
      [1950, 2000, 2050, 2100].map((y) => h('text', { class: 'tick', x: xOf(y).toFixed(1), y: BOX.h + 17, 'text-anchor': y === 1950 ? 'start' : y === 2100 ? 'end' : 'middle' }, y)),
      h('g', { class: 'pointer', visibility: 'hidden' }, h('line', { y1: 0, y2: BOX.h }), lines.map((s) => h('circle', { r: 4.5, style: colour(s) }))),
    ),
  );
}
