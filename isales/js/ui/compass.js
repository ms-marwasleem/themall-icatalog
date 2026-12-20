import { h, s } from './dom.js';
import { t } from '../i18n.js';
/** Compass icon: the RED needle points to the REAL north. `deg` = how many degrees north is rotated clockwise from "up" on the picture (0 = north is up).
 *  Everything (needle + the N letter) lives inside one SVG, so it renders the same on screen, in the dashboard and inside client PDFs. */
export function compass(deg = 0, cls = '') {
  const svg = s('svg', { viewBox: '-58 -58 116 116', class: 'cp-svg' },
    s('circle', { r: 40, fill: 'rgba(8,14,28,.78)', stroke: '#E2BC70', 'stroke-width': 2.5 }),
    s('g', { transform: `rotate(${deg})` },
      s('path', { d: 'M0 -34 L8.5 0 L-8.5 0 Z', fill: '#E5484D' }), s('path', { d: 'M0 34 L8.5 0 L-8.5 0 Z', fill: 'rgba(255,255,255,.6)' }),
      s('circle', { r: 3.2, fill: '#0b1220', stroke: '#E5484D', 'stroke-width': 1.5 }),
      s('text', { transform: `translate(0 -49) rotate(${-deg})`, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 15, 'font-weight': 700, fill: '#E5484D' }, document.createTextNode(t().northShort))));
  return h('div.compass' + (cls ? '.' + cls : ''), { title: t().north }, svg);
}
