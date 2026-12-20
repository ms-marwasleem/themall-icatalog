import { s } from './dom.js';
import { data } from '../store.js';

const COLORS = { available: '#48C484', sold: '#DE5454', reserved: '#9CA2B2' };
export const statusColor = st => COLORS[st];
const masks = new Map(); // code -> {w,h,alpha,cx,cy}

function loadMask(code) {
  if (masks.has(code)) return masks.get(code);
  const p = new Promise(res => {
    const img = new Image(); img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
      const d = cx.getImageData(0, 0, c.width, c.height).data; let sx = 0, sy = 0, n = 0, top = 1e9, x0 = 1e9, x1 = 0, y1 = 0;
      for (let y = 0; y < c.height; y += 3) for (let x = 0; x < c.width; x += 3) if (d[(y * c.width + x) * 4 + 3] > 128) { sx += x; sy += y; n++; if (y < top) top = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x; }
      res({ w: c.width, h: c.height, d, cx: sx / n, cy: sy / n, top, x0, x1, y1 });
    }; img.src = `assets/plans/${code}.png`;
  });
  masks.set(code, p); return p;
}

/** Mark which side of the mall is the front (أمامي) and which is the back (خلفي), each as a word + an arrow pointing outside. Side is set in the dashboard. */
function marks(vx, vy, vw, vh) {
  const side = data.project.plan?.frontSide || 'bottom', horiz = side === 'left' || side === 'right', pad = horiz ? 340 : 165;
  const view = horiz ? [vx - pad, vy, vw + 2 * pad, vh] : [vx, vy - pad, vw, vh + 2 * pad];
  const opp = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }[side], node = s('g', { class: 'pmarks' });
  const one = (sd, ar, en, front) => {
    const cx = vx + vw / 2, cy = vy + vh / 2, v = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }[sd];
    const bx = sd === 'left' ? vx : sd === 'right' ? vx + vw : cx, by = sd === 'top' ? vy : sd === 'bottom' ? vy + vh : cy;
    const x1 = bx + v[0] * 10, y1 = by + v[1] * 10, x2 = bx + v[0] * 80, y2 = by + v[1] * 80;
    const ang = Math.atan2(v[1], v[0]), hd = (a) => `${x2 - Math.cos(ang + a) * 34},${y2 - Math.sin(ang + a) * 34}`;
    const col = front ? '#E2BC70' : 'rgba(226,188,112,.6)';
    const tx = horiz ? x2 + v[0] * 40 : cx, ty = horiz ? cy + 18 : (v[1] > 0 ? y2 + 62 : y2 - 24), anchor = horiz ? (v[0] > 0 ? 'start' : 'end') : 'middle';
    const txt = (cls, str) => s('text', { class: 'pm-t ' + cls, x: tx, y: ty, 'text-anchor': anchor, fill: col, 'font-size': 54, 'font-weight': 600 }, document.createTextNode(str));
    node.append(s('line', { x1, y1, x2, y2, stroke: col, 'stroke-width': 9, 'stroke-linecap': 'round' }), s('polyline', { points: `${hd(.5)} ${x2},${y2} ${hd(-.5)}`, fill: 'none', stroke: col, 'stroke-width': 9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), txt('lg-ar', ar), txt('lg-en', en));
  };
  one(side, 'أمامي · خارجية', 'Front · outside', true); one(opp, 'خلفي · خارجية', 'Back · outside', false);
  return { view, node };
}

/**
 * Interactive floor plan.
 * opts: { floor, onPick(code), styleFor(unit) -> {opacity, selected} | null (null = hide) }
 */
export function planView(floor, opts = {}) {
  const g = data.geometry[floor], [vx, vy, vw, vh] = g.view, mk = opts.marks === false ? null : marks(vx, vy, vw, vh);
  const svg = s('svg', { class: 'plan-svg', viewBox: mk ? mk.view.join(' ') : `${vx} ${vy} ${vw} ${vh}`, preserveAspectRatio: 'xMidYMid meet' });
  if (mk) svg.append(mk.node);
  const defs = s('defs'); svg.append(defs);
  svg.append(s('image', { href: `assets/plan-bg/${floor}.webp`, x: g.bg.x, y: g.bg.y, width: g.bg.w, height: g.bg.h }));
  const nodes = {};
  for (const [code, m] of Object.entries(g.masks)) {
    const mask = s('mask', { id: `m-${floor}-${code}`, style: 'mask-type:alpha' }, s('image', { href: `assets/plans/${code}.png`, x: m.x, y: m.y, width: m.w, height: m.h }));
    defs.append(mask);
    const rect = s('rect', { class: 'u', x: m.x, y: m.y, width: m.w, height: m.h, mask: `url(#m-${floor}-${code})`, fill: '#888' });
    const grp = s('g', { class: 'u-g' }, rect); svg.append(grp); nodes[code] = { grp, rect }; loadMask(code);
  }
  function update(styleFor = opts.styleFor) {
    for (const [code, n] of Object.entries(nodes)) {
      const u = data.units[code], st = styleFor(u);
      if (!st) { n.rect.style.opacity = 0; n.grp.classList.remove('sel'); continue; }
      n.rect.setAttribute('fill', COLORS[u.status]); n.rect.style.opacity = st.opacity;
      n.grp.classList.toggle('sel', !!st.selected); n.grp.style.setProperty('--glow', COLORS[u.status]);
      if (st.selected) svg.append(n.grp); // bring to front
    }
  }
  svg.addEventListener('click', async e => {
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    for (const [code, m] of Object.entries(g.masks).sort((a, b) => a[1].w * a[1].h - b[1].w * b[1].h)) {
      const x = Math.round(p.x - m.x), y = Math.round(p.y - m.y);
      if (x < 0 || y < 0 || x >= m.w || y >= m.h) continue;
      const mk = await loadMask(code);
      if (mk.d[(y * mk.w + x) * 4 + 3] > 100) { opts.onPick?.(code, e); return; }
    }
    opts.onPick?.(null, e);
  });
  /** screen point (relative to `rel` element) of a unit's top-centre, for bubbles */
  async function anchor(code, rel) {
    const m = g.masks[code], mk = await loadMask(code);
    const pt = svg.createSVGPoint(); pt.x = m.x + mk.cx; pt.y = m.y + mk.top;
    const sp = pt.matrixTransform(svg.getScreenCTM()), r = rel.getBoundingClientRect();
    return { x: sp.x - r.left, y: sp.y - r.top };
  }
  /** tight screen rectangle of a unit relative to `rel` (for placing popups next to it, never over it) */
  async function rect(code, rel) {
    const m = g.masks[code], mk = await loadMask(code), k = m.w / mk.w, r = rel.getBoundingClientRect();
    const pt = (x, y) => { const p = svg.createSVGPoint(); p.x = m.x + x * k; p.y = m.y + y * k; const q = p.matrixTransform(svg.getScreenCTM()); return [q.x - r.left, q.y - r.top]; };
    const [l, t] = pt(mk.x0, mk.top), [rr, b] = pt(mk.x1, mk.y1); return { l, t, r: rr, b };
  }
  update(opts.styleFor || (() => ({ opacity: .2 })));
  return { el: svg, update, anchor, rect };
}

/** Small static thumbnail with one unit highlighted (shortlist / comparison). */
export function miniPlan(unit) {
  const g = data.geometry[unit.floor], [vx, vy, vw, vh] = g.view, m = g.masks[unit.code];
  const id = `mini-${unit.code}-${Math.random().toString(36).slice(2, 7)}`;
  return s('svg', { class: 'thumb', viewBox: `${vx} ${vy} ${vw} ${vh}` },
    s('defs', {}, s('mask', { id, style: 'mask-type:alpha' }, s('image', { href: `assets/plans/${unit.code}.png`, x: m.x, y: m.y, width: m.w, height: m.h }))),
    s('image', { href: `assets/plan-bg/${unit.floor}.webp`, x: g.bg.x, y: g.bg.y, width: g.bg.w, height: g.bg.h }),
    s('rect', { x: m.x, y: m.y, width: m.w, height: m.h, mask: `url(#${id})`, fill: COLORS[unit.status] }),
    s('circle', { cx: m.x + m.w / 2, cy: m.y + m.h / 2, r: Math.max(m.w, m.h) * .62, fill: 'none', stroke: '#E2BC70', 'stroke-width': 16 }));
}

/** Flat PNG thumbnail (data URL) of a unit on its floor, drawn with canvas (used by the PDF, where SVG <image> can't load files). */
export async function planThumb(unit, w = 700) {
  const g = data.geometry[unit.floor], [vx, vy, vw, vh] = g.view, m = g.masks[unit.code];
  const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  const [bg, mk] = await Promise.all([load(`assets/plan-bg/${unit.floor}.webp`), load(`assets/plans/${unit.code}.png`)]);
  const sc = w / vw, c = document.createElement('canvas'); c.width = w; c.height = Math.round(vh * sc);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.scale(sc, sc); x.translate(-vx, -vy);
  if (bg) x.drawImage(bg, g.bg.x, g.bg.y, g.bg.w, g.bg.h);
  if (mk) { const o = document.createElement('canvas'); o.width = m.w; o.height = m.h; const ox = o.getContext('2d'); ox.drawImage(mk, 0, 0, m.w, m.h);
    ox.globalCompositeOperation = 'source-in'; ox.fillStyle = COLORS[unit.status]; ox.fillRect(0, 0, m.w, m.h); x.drawImage(o, m.x, m.y); }
  x.beginPath(); x.arc(m.x + m.w / 2, m.y + m.h / 2, Math.max(m.w, m.h) * .62, 0, 7); x.strokeStyle = '#E2BC70'; x.lineWidth = 16; x.stroke();
  return c.toDataURL('image/png');
}
