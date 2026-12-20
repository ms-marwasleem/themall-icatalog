import { h, s } from './dom.js';
import { t } from '../i18n.js';
/** Compass icon: the needle points to the REAL north. `deg` = how many degrees north is rotated clockwise from "up" on the picture (0 = north is up). */
export function compass(deg = 0, cls = '') {
  const svg = s('svg', { viewBox: '-50 -50 100 100', class: 'cp-svg' },
    s('circle', { r: 44, fill: 'rgba(8,14,28,.72)', stroke: '#E2BC70', 'stroke-width': 2.5 }),
    s('g', { transform: `rotate(${deg})` },
      s('path', { d: 'M0 -38 L9 0 L-9 0 Z', fill: '#E2BC70' }), s('path', { d: 'M0 38 L9 0 L-9 0 Z', fill: 'rgba(255,255,255,.35)' }),
      s('circle', { r: 3.2, fill: '#0b1220', stroke: '#E2BC70', 'stroke-width': 1.5 })));
  return h('div.compass' + (cls ? '.' + cls : ''), { title: t().north }, svg, h('span.cp-n', { style: { transform: `rotate(${deg}deg) translateY(-3.4rem) rotate(${-deg}deg)` } }, t().northShort));
}
