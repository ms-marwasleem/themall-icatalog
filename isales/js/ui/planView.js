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
      const d = cx.getImageData(0, 0, c.width, c.height).data; let sx = 0, sy = 0, n = 0, top = 1e9;
      for (let y = 0; y < c.height; y += 3) for (let x = 0; x < c.width; x += 3) if (d[(y * c.width + x) * 4 + 3] > 128) { sx += x; sy += y; n++; if (y < top) top = y; }
      res({ w: c.width, h: c.height, d, cx: sx / n, cy: sy / n, top });
    }; img.src = `assets/plans/${code}.png`;
  });
  masks.set(code, p); return p;
}

/**
 * Interactive floor plan.
 * opts: { floor, onPick(code), styleFor(unit) -> {opacity, selected} | null (null = hide) }
 */
export function planView(floor, opts = {}) {
  const g = data.geometry[floor], [vx, vy, vw, vh] = g.view;
  const svg = s('svg', { class: 'plan-svg', viewBox: `${vx} ${vy} ${vw} ${vh}`, preserveAspectRatio: 'xMidYMid meet' });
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
  update(opts.styleFor || (() => ({ opacity: .2 })));
  return { el: svg, update, anchor };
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
