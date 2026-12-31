import { col } from './palette.js';
// Flat plan picture of one unit (canvas -> data URL). Pure: everything it needs is passed in, so the app, the PDF and the client web page share it.
export const COLORS = { available: col('--ok'), sold: col('--bad'), reserved: col('--viz-grey') };

/** opts: { geometry, plan (project.plan), lang, w, base (asset folder prefix, '' relative or '/' absolute) } */
/** The drawn plan a unit's shape lives on (normally its own floor; a unit moved to another floor in the dashboard keeps its drawing). */
export const geoKey = (geometry, unit) => geometry[unit.floor]?.masks[unit.code] ? unit.floor : (Object.keys(geometry).find(k => geometry[k].masks[unit.code]) || unit.floor);
export async function drawPlanThumb(unit, { geometry, plan, lang, w = 700, base = '' }) {
  const gk = geoKey(geometry, unit), g = geometry[gk], [vx, vy, vw, vh] = g.view, m = g.masks[unit.code];
  const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  const [bg, mk] = await Promise.all([load(`${base}assets/plan-bg/${gk}.webp`), load(`${base}assets/plans/${unit.code}.png`)]);
  // surroundings (same as the on-screen plan): street lines + names on the 4 sides, and "Mall front" on the front side
  const pl = plan || {}, side = pl.frontSide || 'bottom', st0 = pl.streets || {}, ar = lang === 'ar';
  const MAP = { bottom: { bottom: 'front', top: 'back', right: 'right', left: 'left' }, top: { top: 'front', bottom: 'back', left: 'right', right: 'left' }, left: { left: 'front', right: 'back', bottom: 'right', top: 'left' }, right: { right: 'front', left: 'back', top: 'right', bottom: 'left' } }[side] || {};
  const pad = sd => (sd === side ? 170 : 125), P = { top: pad('top'), bottom: pad('bottom'), left: pad('left'), right: pad('right') };
  const TW = vw + P.left + P.right, TH = vh + P.top + P.bottom;
  try { await document.fonts.load('300 42px Alexandria'); } catch (e) { /* font optional */ }
  const sc = w / TW, c = document.createElement('canvas'); c.width = w; c.height = Math.round(TH * sc);
  const x = c.getContext('2d'); x.fillStyle = col('--white'); x.fillRect(0, 0, c.width, c.height); x.scale(sc, sc); x.translate(-(vx - P.left), -(vy - P.top));
  if (bg) x.drawImage(bg, g.bg.x, g.bg.y, g.bg.w, g.bg.h);
  if (mk) { const o = document.createElement('canvas'); o.width = m.w; o.height = m.h; const ox = o.getContext('2d'); ox.drawImage(mk, 0, 0, m.w, m.h);
    ox.globalCompositeOperation = 'source-in'; ox.fillStyle = COLORS[unit.status]; ox.fillRect(0, 0, m.w, m.h); x.drawImage(o, m.x, m.y); }
  x.beginPath(); x.arc(m.x + m.w / 2, m.y + m.h / 2, Math.max(m.w, m.h) * .62, 0, 7); x.strokeStyle = col('--gold-bright'); x.lineWidth = 16; x.stroke();
  const COL = col('--info'), cx = vx + vw / 2, cy = vy + vh / 2, label = (xx, yy, str, rot) => { x.save(); x.translate(xx, yy); if (rot) x.rotate(rot * Math.PI / 180); x.fillText(str, 0, 0); x.restore(); };
  x.strokeStyle = COL; x.fillStyle = COL; x.font = '300 42px Alexandria, sans-serif'; x.textAlign = 'center'; x.direction = ar ? 'rtl' : 'ltr'; x.lineWidth = 2.4; x.lineCap = 'round';
  for (const sd of ['top', 'bottom', 'left', 'right']) {
    const front = sd === side, nm = st0[MAP[sd]] || {}, far = front ? 85 : 45, v = { top: -1, bottom: 1, left: -1, right: 1 }[sd], horiz = sd === 'top' || sd === 'bottom';
    const o = v * far, o2 = v * (far + 42), o3 = v * 44, name = ar ? (nm.ar || nm.en) : (nm.en || nm.ar);
    x.setLineDash([14, 9]); x.globalAlpha = .7; x.beginPath();
    if (horiz) { const yy = (v > 0 ? vy + vh : vy) + o; x.moveTo(vx + vw * .05, yy); x.lineTo(vx + vw * .95, yy); }
    else { const xx = (v > 0 ? vx + vw : vx) + o; x.moveTo(xx, vy + vh * .05); x.lineTo(xx, vy + vh * .95); }
    x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
    if (horiz) { const base = v > 0 ? vy + vh : vy;
      if (front) label(cx, base + o3 + (v > 0 ? 8 : -2), ar ? 'واجهة المول' : 'Mall front');
      if (name) label(cx, base + o2 + (v > 0 ? 16 : -4), name);
    } else { const base = v > 0 ? vx + vw : vx, rot = v > 0 ? 90 : -90;
      if (front) label(base + o3 + (v > 0 ? 8 : -2), cy, ar ? 'واجهة المول' : 'Mall front', rot);
      if (name) label(base + o2 + (v > 0 ? 16 : -4), cy, name, rot);
    }
  }
  return c.toDataURL('image/png');
}
