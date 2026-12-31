import { h, s } from '../dom.js';
import { db, userById } from '../../data/db.js';
import { getLang } from '../../i18n.js';
import { fmtDate } from '../../core/date.js';
import { DAY } from './period.js';
import { col } from '../palette.js';

// Sales numbers + the two charts of the Overview (team bars, weekly line). The same functions feed the Reports tab (preview, PDF, Excel).
const lg = () => getLang() === 'en' ? 'en' : 'ar';
const TX = { ar: { m: 'مليون', k: 'ألف', egp: 'جنيه مصري', team: 'مبيعات الفريق', mine: 'مبيعاتك', week: 'المبيعات خلال الفترة', salesV: 'قيمة المبيعات في الفترة', soldU: 'وحدات بيعت', quotes: 'عروض أسعار أُرسلت', opened: 'عروض أسعار فتحها العملاء', unit: n => `${n} وحدة`, offer: n => `${n} عرض`, none: 'لا توجد مبيعات في هذه الفترة', all: 'الفترة كلها', who: 'الفريق كله' },
  en: { m: 'M', k: 'K', egp: 'EGP', team: 'Team sales', mine: 'Your sales', week: 'Sales over the period', salesV: 'Sales value in period', soldU: 'Units sold', quotes: 'Quotes sent', opened: 'Quotes opened by clients', unit: n => `${n} units`, offer: n => `${n} quotes`, none: 'No sales in this period', all: 'Whole period', who: 'Whole team' } };
/** The currency word used in the dashboard: short, without the country («جنيه» not «جنيه مصري», «ريال» not «ريال سعودي»). */
const CUR_AR = { EGP: 'جنيه', USD: 'دولار', EUR: 'يورو', SAR: 'ريال', AED: 'درهم', KWD: 'دينار', QAR: 'ريال', BHD: 'دينار', OMR: 'ريال' };
export const curWord = () => { const c = db.project?.currency || {}; return lg() === 'en' ? (c.en || 'EGP') : (CUR_AR[c.en || 'EGP'] || c.ar || 'جنيه'); };
export const ST = () => ({ ...TX[lg()], egp: curWord() });
/** Money in millions (or thousands when small): 48.6 مليون */
export function money(v) { const T = ST(), a = Math.abs(v), f = n => n.toLocaleString('en-US', { maximumFractionDigits: 1 }); return a >= 1e6 ? `${f(v / 1e6)} ${T.m}` : a >= 1e3 ? `${f(v / 1e3)} ${T.k}` : f(v); }
const wStart = at => { const d = new Date(at); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 1) % 7); return d.getTime(); }; // weeks start on Saturday

/** Money split for a KPI card: the big number alone, and the small unit («مليون جنيه»). */
export function moneyParts(v) { const T = ST(), a = Math.abs(v), f = n => n.toLocaleString('en-US', { maximumFractionDigits: 1 }); return a >= 1e6 ? [f(v / 1e6), T.m] : a >= 1e3 ? [f(v / 1e3), T.k] : [f(v), '']; }
/** KPI numbers for the cards. */
export function kpiData(c) {
  const T = ST(), sold = c.ev.sold, opened = c.shares.filter(x => x.opens > 0).length;
  return [[T.salesV, ...(([n, sc]) => [n, (sc + ' ' + T.egp).trim()])(moneyParts(sold.reduce((n, e) => n + e.price, 0))), sold.reduce((n, e) => n + e.price, 0)], [T.soldU, String(sold.length), ''], [T.quotes, String(c.shares.length), ''], [T.opened, String(opened), '']];
}
/** Sales value per employee (descending). */
export function teamRows(c) {
  const m = new Map(); for (const e of c.ev.sold) { const o = m.get(e.by) || { name: userById(e.by)?.name || e.byName || '—', v: 0, n: 0 }; o.v += e.price; o.n++; m.set(e.by, o); }
  return [...m.values()].sort((a, b) => b.v - a.v);
}
/** Sales value over the chosen period, empty steps included so the line is continuous. Step follows the period length: days up to 31 days, weeks up to ~4 months, months beyond. */
const dStart = at => { const d = new Date(at); d.setHours(0, 0, 0, 0); return d.getTime(); };
const mStart = at => { const d = new Date(at); d.setHours(0, 0, 0, 0); d.setDate(1); return d.getTime(); };
export function weekPoints(c) {
  const ev = c.ev.sold; if (!ev.length) return [];
  const t0 = Math.max(c.lo, Math.min(...ev.map(e => e.at))), t1 = Math.min(Date.now(), c.hi), days = (t1 - t0) / DAY + 1;
  const key = days <= 31 ? dStart : days <= 120 ? wStart : mStart, next = k => { const d = new Date(k); if (key === dStart) d.setDate(d.getDate() + 1); else if (key === wStart) d.setDate(d.getDate() + 7); else d.setMonth(d.getMonth() + 1); return key(d.getTime() + 36e5 * 3); };
  const pts = []; for (let k = key(t0), i = 0; k <= t1 && i < 120; k = next(k), i++) pts.push({ at: k, v: 0, n: 0 });
  for (const e of ev) { const p = pts.find(x => x.at === key(e.at)); if (p) { p.v += e.price; p.n++; } }
  return pts;
}

/** Horizontal bars (pure HTML, so it prints in the PDF). rows = [{name, v}] */
export function barChart(rows, { empty } = {}) {
  const T = ST(); if (!rows.length) return h('div.sub.dim', {}, empty || T.none); const max = Math.max(...rows.map(r => r.v)) || 1;
  return h('div.bars', {}, h('div.bars-u.sub.dim', {}, T.egp), rows.map(r => h('div.bar-r', {}, h('span.bar-n', {}, r.name), h('div.bar-t', {}, h('i', { style: { width: Math.max(2, r.v / max * 100) + '%' } }), h('b', {}, money(r.v))))));
}
/** Line chart of weekly sales (SVG shapes only; labels are HTML). */
export function lineChart(pts, { empty } = {}) {
  const T = ST(); if (!pts.length) return h('div.sub.dim', {}, empty || T.none);
  const W = 400, H = 170, px = 16, py = 14, max = Math.max(...pts.map(p => p.v)) || 1, X = i => pts.length === 1 ? W / 2 : px + i * (W - 2 * px) / (pts.length - 1), Y = v => H - py - v / max * (H - 2 * py);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'line-svg', role: 'img', preserveAspectRatio: 'none' });
  for (let i = 0; i < 4; i++) svg.append(s('line', { x1: 0, x2: W, y1: py + i * (H - 2 * py) / 3, y2: py + i * (H - 2 * py) / 3, stroke: col('--white-a07'), 'stroke-width': 1 }));
  svg.append(s('polyline', { points: pts.map((p, i) => `${X(i)},${Y(p.v)}`).join(' '), fill: 'none', stroke: col('--viz-line'), 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  pts.forEach((p, i) => svg.append(s('circle', { cx: X(i), cy: Y(p.v), r: 4, fill: col('--on-gold-3'), stroke: col('--viz-line'), 'stroke-width': 2 }, s('title', {}, `${fmtDate(p.at)}: ${money(p.v)} ${T.egp}`))));
  return h('div.linec', {}, h('div.bars-u.sub.dim', {}, `${T.egp} · ${T.all}: ${money(Math.max(...pts.map(p => p.v)))} ${lg() === 'ar' ? 'أعلى نقطة' : 'peak'}`), svg, h('div.line-x.sub.dim', {}, h('span', {}, fmtDate(pts[0].at)), pts.length > 1 ? h('span', {}, fmtDate(pts[pts.length - 1].at)) : null));
}
export const chartCards = (c, own) => { const T = ST(); return [
  h('div.card2.ch-card', {}, h('h4', {}, T.week), lineChart(weekPoints(c))),
  h('div.card2.ch-card', {}, h('h4', {}, own ? T.mine : T.team), barChart(teamRows(c)))]; };
