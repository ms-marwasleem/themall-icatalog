import { h, s } from './dom.js';
import { t } from '../i18n.js';
import { col } from './palette.js';
/** Compass icon: the RED needle points to the REAL north. `deg` = how many degrees north is rotated clockwise from "up" on the picture (0 = north is up).
 *  Everything (needle + the N letter) lives inside one SVG, so it renders the same on screen, in the dashboard and inside client PDFs. */
export function compass(deg = 0, cls = '') {
  const flip = deg > 90 && deg < 270, r = 37, a = deg * Math.PI / 180;
  /* the word «الشمال» sits on the needle's own line, just beyond the circle, and turns with it (kept readable: never upside-down) */
  const lx = Math.sin(a) * r, ly = -Math.cos(a) * r;
  const svg = s('svg', { viewBox: '-46 -46 92 92', class: 'cp-svg' },
    s('circle', { r: 27, fill: col('--white'), stroke: col('--gold-bright'), 'stroke-width': 2 }),
    s('g', { transform: `rotate(${deg})` },
      s('path', { d: 'M0 -22 L6 0 L-6 0 Z', fill: col('--bad-2') }), s('path', { d: 'M0 22 L6 0 L-6 0 Z', fill: col('--compass-tail') }),
      s('circle', { r: 2.4, fill: col('--white'), stroke: col('--bad-2'), 'stroke-width': 1.2 })),
    s('text', { x: 0, y: 0, transform: `translate(${lx.toFixed(2)} ${ly.toFixed(2)}) rotate(${flip ? deg + 180 : deg}) translate(0 3.4)`, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 600, fill: cls === 'cl' ? col('--ink-black') : col('--white'), ...(cls === 'cl' ? {} : { stroke: col('--navy-a85'), 'stroke-width': 2.4, 'paint-order': 'stroke' }) }, document.createTextNode(t().northShort)));
  return h('div.compass' + (cls ? '.' + cls : ''), { title: t().north }, svg);
}
