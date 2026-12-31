import { h, s } from '../dom.js';
import { col } from '../palette.js';
/** Palette for pie slices (distinguishable on the dark dashboard). */
export const PIE_COLORS = ['--viz-gold', '--viz-green', '--viz-blue', '--viz-red', '--viz-purple', '--viz-orange', '--viz-cyan', '--viz-grey'].map(col);
/**
 * Donut chart with a legend. rows = [[label, value, extraText?]]; at most `max` slices, the rest are merged into "other".
 * Every slice has a visible label in the legend (value and share), so the chart never depends on colour alone.
 */
export function pie(rows, { other = 'Other', empty = '—', max = 6, center, onPick } = {}) {
  const list = rows.filter(r => r[1] > 0).sort((a, b) => b[1] - a[1]);
  if (!list.length) return h('div.sub.dim', {}, empty);
  let data = list.slice(0, max); if (list.length > max) data.push([other, list.slice(max).reduce((n, r) => n + r[1], 0), '']);
  const total = data.reduce((n, r) => n + r[1], 0), R = 46, C = 2 * Math.PI * R; let off = 0;
  const svg = s('svg', { viewBox: '0 0 120 120', class: 'pie-svg', role: 'img' });
  svg.append(s('circle', { cx: 60, cy: 60, r: R, fill: 'none', stroke: col('--white-a06'), 'stroke-width': 20 }));
  data.forEach((r, i) => { const len = r[1] / total * C;
    svg.append(s('circle', { cx: 60, cy: 60, r: R, fill: 'none', stroke: PIE_COLORS[i % PIE_COLORS.length], 'stroke-width': 20, 'stroke-dasharray': `${Math.max(0, len - (data.length > 1 ? 1 : 0))} ${C}`, 'stroke-dashoffset': -off, transform: 'rotate(-90 60 60)' }, s('title', {}, `${r[0]}: ${r[1]}`))); off += len; });
  svg.append(s('text', { x: 60, y: 66, 'text-anchor': 'middle', class: 'pie-c' }, String(center ?? total)));
  const legend = h('div.pie-lg', {}, data.map((r, i) => h('div.pie-i' + (onPick && r[3] !== undefined ? '.pick' : ''), { onclick: onPick && r[3] !== undefined ? () => onPick(r[3]) : null }, h('i', { style: { background: PIE_COLORS[i % PIE_COLORS.length] } }), h('span', {}, r[0]), h('b', {}, ...(r[2] ? [r[2]] : [h('bdi', {}, String(r[1])), ' · ', h('bdi', {}, Math.round(r[1] / total * 100) + '%')])))));
  return h('div.pie', {}, svg, legend);
}
