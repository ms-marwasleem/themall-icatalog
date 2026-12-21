import { s } from './dom.js';
import { data } from '../store.js';
import { getLang } from '../i18n.js';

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

/** Surroundings: thin light-blue street lines + small names on the four sides of the plan; the mall front side also says "Mall front". Names come from the dashboard (project.plan.streets). */
function marks(vx, vy, vw, vh) {
  const pl = data.project.plan || {}, side = pl.frontSide || 'bottom', st0 = pl.streets || {};
  /* Streets are named relative to the mall (front / back / its right / its left, seen when facing the front from outside); map them onto the plan sides. */
  const MAP = { bottom: { bottom: 'front', top: 'back', right: 'right', left: 'left' }, top: { top: 'front', bottom: 'back', left: 'right', right: 'left' }, left: { left: 'front', right: 'back', bottom: 'right', top: 'left' }, right: { right: 'front', left: 'back', top: 'right', bottom: 'left' } }[side] || {};
  const st = {}; for (const sd of ['top', 'bottom', 'left', 'right']) st[sd] = st0[MAP[sd]] || {};
  const pad = sd => (sd === side ? 155 : 112), P = { top: pad('top'), bottom: pad('bottom'), left: pad('left'), right: pad('right') };
  const view = [vx - P.left, vy - P.top, vw + P.left + P.right, vh + P.top + P.bottom];
  const node = s('g', { class: 'pmarks', fill: '#9CC8F2', stroke: 'none', opacity: .75 }), FS = 34, COL = '#9CC8F2';
  const txt = (cls, x, y, str, rot) => s('text', { class: 'pm-t ' + cls, x, y, 'text-anchor': 'middle', 'font-size': FS, 'font-weight': 300, fill: COL, direction: cls === 'lg-ar' ? 'rtl' : 'ltr', ...(rot ? { transform: `rotate(${rot} ${x} ${y})` } : {}) }, document.createTextNode(str));
  const both = (x, y, ar, en, rot) => [txt('lg-ar', x, y, ar, rot), txt('lg-en', x, y, en, rot)];
  const cx = vx + vw / 2, cy = vy + vh / 2;
  for (const sd of ['top', 'bottom', 'left', 'right']) {
    const front = sd === side, nm = st[sd] || {}, far = front ? 85 : 45, v = { top: -1, bottom: 1, left: -1, right: 1 }[sd], horiz = sd === 'top' || sd === 'bottom';
    const o = v * far, o2 = v * (far + 34), o3 = v * 44;
    const ln = horiz ? s('line', { x1: vx + vw * .05, x2: vx + vw * .95, y1: (v > 0 ? vy + vh : vy) + o, y2: (v > 0 ? vy + vh : vy) + o, stroke: COL, 'stroke-width': 2.4, 'stroke-dasharray': '14 9', 'stroke-linecap': 'round', opacity: .6 })
      : s('line', { y1: vy + vh * .05, y2: vy + vh * .95, x1: (v > 0 ? vx + vw : vx) + o, x2: (v > 0 ? vx + vw : vx) + o, stroke: COL, 'stroke-width': 2.4, 'stroke-dasharray': '14 9', 'stroke-linecap': 'round', opacity: .6 });
    node.append(ln);
    if (horiz) {
      const base = v > 0 ? vy + vh : vy;
      if (front) node.append(...both(cx, base + o3 + (v > 0 ? 8 : -2), 'واجهة المول', 'Mall front'));
      if (nm.ar || nm.en) node.append(...both(cx, base + o2 + (v > 0 ? 12 : -4), nm.ar || nm.en, nm.en || nm.ar));
    } else {
      const base = v > 0 ? vx + vw : vx, rot = v > 0 ? 90 : -90;
      if (front) node.append(...both(base + o3 + (v > 0 ? 8 : -2), cy, 'واجهة المول', 'Mall front', rot));
      if (nm.ar || nm.en) node.append(...both(base + o2 + (v > 0 ? 12 : -4), cy, nm.ar || nm.en, nm.en || nm.ar, rot));
    }
  }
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
  // surroundings (same as the on-screen plan): street lines + names on the 4 sides, and "Mall front" on the front side
  const pl = data.project.plan || {}, side = pl.frontSide || 'bottom', st0 = pl.streets || {}, ar = getLang() === 'ar';
  const MAP = { bottom: { bottom: 'front', top: 'back', right: 'right', left: 'left' }, top: { top: 'front', bottom: 'back', left: 'right', right: 'left' }, left: { left: 'front', right: 'back', bottom: 'right', top: 'left' }, right: { right: 'front', left: 'back', top: 'right', bottom: 'left' } }[side] || {};
  const pad = sd => (sd === side ? 155 : 112), P = { top: pad('top'), bottom: pad('bottom'), left: pad('left'), right: pad('right') };
  const TW = vw + P.left + P.right, TH = vh + P.top + P.bottom;
  try { await document.fonts.load('300 34px Alexandria'); } catch (e) { /* font optional */ }
  const sc = w / TW, c = document.createElement('canvas'); c.width = w; c.height = Math.round(TH * sc);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.scale(sc, sc); x.translate(-(vx - P.left), -(vy - P.top));
  if (bg) x.drawImage(bg, g.bg.x, g.bg.y, g.bg.w, g.bg.h);
  if (mk) { const o = document.createElement('canvas'); o.width = m.w; o.height = m.h; const ox = o.getContext('2d'); ox.drawImage(mk, 0, 0, m.w, m.h);
    ox.globalCompositeOperation = 'source-in'; ox.fillStyle = COLORS[unit.status]; ox.fillRect(0, 0, m.w, m.h); x.drawImage(o, m.x, m.y); }
  x.beginPath(); x.arc(m.x + m.w / 2, m.y + m.h / 2, Math.max(m.w, m.h) * .62, 0, 7); x.strokeStyle = '#E2BC70'; x.lineWidth = 16; x.stroke();
  const COL = '#3F7DB8', cx = vx + vw / 2, cy = vy + vh / 2, label = (xx, yy, str, rot) => { x.save(); x.translate(xx, yy); if (rot) x.rotate(rot * Math.PI / 180); x.fillText(str, 0, 0); x.restore(); };
  x.strokeStyle = COL; x.fillStyle = COL; x.font = '300 34px Alexandria, sans-serif'; x.textAlign = 'center'; x.direction = ar ? 'rtl' : 'ltr'; x.lineWidth = 2.4; x.lineCap = 'round';
  for (const sd of ['top', 'bottom', 'left', 'right']) {
    const front = sd === side, nm = st0[MAP[sd]] || {}, far = front ? 85 : 45, v = { top: -1, bottom: 1, left: -1, right: 1 }[sd], horiz = sd === 'top' || sd === 'bottom';
    const o = v * far, o2 = v * (far + 34), o3 = v * 44, name = ar ? (nm.ar || nm.en) : (nm.en || nm.ar);
    x.setLineDash([14, 9]); x.globalAlpha = .7; x.beginPath();
    if (horiz) { const yy = (v > 0 ? vy + vh : vy) + o; x.moveTo(vx + vw * .05, yy); x.lineTo(vx + vw * .95, yy); }
    else { const xx = (v > 0 ? vx + vw : vx) + o; x.moveTo(xx, vy + vh * .05); x.lineTo(xx, vy + vh * .95); }
    x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
    if (horiz) { const base = v > 0 ? vy + vh : vy;
      if (front) label(cx, base + o3 + (v > 0 ? 8 : -2), ar ? 'واجهة المول' : 'Mall front');
      if (name) label(cx, base + o2 + (v > 0 ? 12 : -4), name);
    } else { const base = v > 0 ? vx + vw : vx, rot = v > 0 ? 90 : -90;
      if (front) label(base + o3 + (v > 0 ? 8 : -2), cy, ar ? 'واجهة المول' : 'Mall front', rot);
      if (name) label(base + o2 + (v > 0 ? 12 : -4), cy, name, rot);
    }
  }
  return c.toDataURL('image/png');
}
