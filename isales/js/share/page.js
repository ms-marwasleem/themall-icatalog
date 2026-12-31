// The client web page (/s/<id>): shows the units a sales rep picked, with their payment plans.
// Every price / status / area is read LIVE from the dashboard data (the page polls), the values at send time are only kept to tell the client what changed.
import { h, s } from '../ui/dom.js';
import { t, useLang, setCurrency, setFloors } from '../i18n.js';
import { money, nf, iso } from '../core/format.js';
import { planRows } from '../core/planrows.js';
import { geometry } from '../data/units-geometry.js';
import { COLORS, drawPlanThumb } from '../ui/planThumb.js';
import { compass } from '../ui/compass.js';
import { makeCalc, planSig } from './calc.js';
import { S } from './strings.js';

/** TEMPORARY: the address of the iSALES website page (the footer "iSALES" links to it). To be replaced when the page exists. */
const ISALES_SITE_URL = 'https://isales.themall.workers.dev/';
const EMBED = new URLSearchParams(location.search).has('embed'); // shown inside a dashboard pop-up: the pop-up has its own close button
const VIEW = new URLSearchParams(location.search).has('view'); // opened by staff from the dashboard: not counted as a client open
const ID = location.pathname.split('/').filter(Boolean)[1] || '';
const root = document.getElementById('root');
let share = null, now = null, rev = 0, lastKey = '', rows = [], live = null;
const thumbs = new Map();

const num = (n, unit) => h('bdi', { dir: 'rtl' }, `${nf(n)}${unit ? ' ' + unit : ''}`);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const arrowSvg = side => s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', style: `transform:rotate(${{ top: 0, right: 90, bottom: 180, left: 270 }[side]}deg)` }, s('path', { d: 'M12 19V5M5 12l7-7 7 7' }));

function message(title, hint) { root.replaceChildren(h('div.msg', {}, h('b', {}, title), hint || '')); }

async function load() {
  let r; try { r = await fetch(`/api/isales/s/${encodeURIComponent(ID)}?rev=${rev}${share || VIEW ? '' : '&o=1'}`, { cache: 'no-store' }); } catch (e) { if (!share) message(S().offline); return; }
  if (r.status === 404 || r.status === 410) { share = null; return message(S().gone, S().goneHint); }
  const j = await r.json().catch(() => null); if (!r.ok || !j) { if (!share) message(S().offline); return; }
  if (j.unchanged) return;
  share = j.share; now = j.now; rev = j.rev;
  useLang(share.lang === 'en' ? 'en' : 'ar'); setCurrency(now.project.currency || { ar: 'ج.م', en: 'EGP' }); setFloors(now.project.floors);
  const key = JSON.stringify([share, now]); if (key === lastKey && root.firstChild?.classList?.contains('page')) return; lastKey = key;
  render();
}

function locLabel(u) { const l = (now.project.locations || []).find(x => x.id === u.loc); return l ? (l[share.lang === 'en' ? 'en' : 'ar'] || l.ar) : '—'; }

/** What changed since the link was sent (compared with the values saved at send time). */
function changes(calc, items) {
  const f = {}, snap = share.snap || {};
  for (const it of items) {
    const u = now.units[it.code], sn = snap[it.code]; if (!u) continue;
    if (sn) { if (sn.status !== u.status) f.status = 1; if (sn.area !== u.area || !same(sn.dims, u.dims)) f.areas = 1; }
    for (const e of it.picks) {
      if (e.id !== 'custom') { const p = now.project.plans.find(x => x.id === e.id); if (!p || ((share.snapPlans || {})[e.id] != null && share.snapPlans[e.id] !== planSig(p))) f.plans = 1; }
      const info = calc.entryInfo({ ...u, code: it.code }, e, it.disc || 0);
      if (!info) f.plans = 1; else { const old = sn?.totals?.[e.id]; if (old != null && old !== info.q.total) f.prices = 1; }
    }
  }
  return f;
}

function thumbFor(u) {
  const key = `${u.code}|${u.status}|${JSON.stringify(now.project.plan)}|${share.lang}`;
  if (thumbs.has(key)) return thumbs.get(key);
  const p = drawPlanThumb(u, { geometry, plan: now.project.plan, lang: share.lang === 'en' ? 'en' : 'ar', w: 760, base: '/' }).then(src => { thumbs.set(key, src); document.querySelectorAll(`img[data-th="${u.code}"]`).forEach(i => { i.src = src; }); return src; });
  thumbs.set(key, null); void p; return null;
}

function planWrap(u) {
  const T = S(), side = now.project.plan?.frontSide || 'bottom', opp = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }[side], vert = side === 'left' || side === 'right';
  const back = h('span.tg.bk', {}, arrowSvg(opp), T.back); // the blue "mall front" pill was removed on request; only the grey back pill stays
  const img = h('img', { 'data-th': u.code, alt: u.code, src: thumbFor(u) || 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' });
  const frontFirst = side === 'top' || side === 'left', gap = () => h('span');
  return h('div.pw' + (vert ? '.v' : ''), {}, ...(frontFirst ? (vert ? [gap()] : []) : [back]), img, ...(frontFirst ? [back] : (vert ? [gap()] : [])));
}

function render() {
  const T = S(), L = t(), name = share.name, calc = makeCalc(now.project), P = now.project;
  document.title = T.title(name);
  rows = share.items.filter(it => now.units[it.code]).map(it => { const u = { ...now.units[it.code], code: it.code };
    return { u, disc: it.disc || 0, ents: calc.orderPicks(it.picks).map(e => calc.entryInfo(u, e, it.disc || 0)).filter(Boolean) }; });
  const f = changes(calc, share.items), msgs = ['prices', 'status', 'areas', 'plans'].filter(k => f[k]).map(k => T.upd[k]);
  const d = new Date(share.at), date = T.date(d.getDate(), d.getMonth(), d.getFullYear(), T.months);
  const cmp = () => compass(P.plan?.northDeg || 0, 'cl');
  const page = h('div.page', {},
    h('div.hd', {}, h('span', {}, name), h('b', {}, T.title(name))),
    h('div.body', {},
      h('div.rep', { html: T.sentBy(esc(share.rep || ''), date) }),
      msgs.length ? h('div.upd', {}, msgs.join(' · ')) : null,
      h('div.dl', {}, h('button', { onclick: e => makePdf(e.currentTarget) }, h('span', {}, T.dl))),
      h('div.sub', {}, T.tap),
      rows.map(r => h('a.lrow', { href: `#u-${r.u.code}`, onclick: e => { e.preventDefault(); goUnit(r.u.code); } },
        h('div.t', {}, h('b', {}, r.u.code), h('span.inf', {}, [L.floorNames[r.u.floor], num(r.u.area, L.m2), h('bdi', { dir: 'rtl' }, `${r.u.dims[0]}×${r.u.dims[1]}`), locLabel(r.u)].flatMap((x, i) => i ? [' · ', x] : [x]))),
        r.ents.map(i => h('div.lp', {}, h('span', {}, i.name + (i.sub ? ' · ' + i.sub : '')), h('b', {}, money(i.q.total)))))),
      rows.map(r => unit(r, cmp()))),
    h('div.ft', {}, h('a', { href: ISALES_SITE_URL, target: '_blank', rel: 'noopener' }, 'iSALES'), h('small', {}, T.note)));
  // opened by staff from the dashboard (?view=1): a bar to go back; real clients never see it (and this open is not counted)
  const back = VIEW && !EMBED ? h('div.vbar', {}, h('button', { onclick: () => { if (history.length > 1) history.back(); else { window.close(); setTimeout(() => { location.href = '/'; }, 300); } } }, s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', style: share.lang === 'en' ? '' : 'transform:scaleX(-1)' }, s('path', { d: 'M15 5l-7 7 7 7' })), h('span', {}, T.backDash))) : null;
  root.replaceChildren(...(back ? [back] : []), page, h('button.up', { 'aria-label': T.up, title: T.up, onclick: () => scrollTo({ top: 0, behavior: 'smooth' }) }, s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, s('path', { d: 'M12 19V5M5 12l7-7 7 7' }))));
  setStick(); onScroll();
}
const esc = x => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function unit(r, cp) {
  const T = S(), L = t(), u = r.u, acts = (u.acts || []).map(a => L.actNames[a] || a).join('، ');
  return h('section.ub', { id: `u-${u.code}` },
    h('div.uhd', {}, h('div', {}, h('h2', {}, u.code), h('div.stt.st-' + u.status, {}, h('i'), T.statusNow[u.status])), cp),
    planWrap(u),
    h('table', {}, [[L.floor, L.floorNames[u.floor]], [L.area, num(u.area, L.m2)], [L.dims, h('bdi', { dir: 'rtl' }, `${u.dims[0]} × ${u.dims[1]} ${L.meter}`)], [L.position, locLabel(u)], ...(acts ? [[L.activity, acts]] : []), ...(r.disc ? [[L.discBtn, `${r.disc}%`]] : [])]
      .map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, b)))),
    h('div.pt', {}, L.plansTitle),
    r.ents.length ? r.ents.map(i => h('div.ent', {}, h('div.en', {}, h('b', {}, i.name), h('span', {}, i.sub)), h('table', {}, planRows(i).map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, b)))))) : h('div.none', {}, T.noPlans));
}

/* ---------- scrolling: land on the unit's code (below the sticky bar), floating "back to top" button ---------- */
function setStick() { const dl = document.querySelector('.dl'); document.documentElement.style.setProperty('--stk', ((dl ? dl.offsetHeight : 0) + 8) + 'px'); }
function goUnit(code) { const el = document.getElementById('u-' + code); if (!el) return; const y = el.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--stk')) || 70); scrollTo({ top: Math.max(0, y), behavior: 'smooth' }); history.replaceState(null, '', '#u-' + code); }
function onScroll() { document.querySelector('.up')?.classList.toggle('on', scrollY > 420); }
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', setStick);

/* ---------- PDF (built here from the current data) ---------- */
async function makePdf(btn) {
  const T = S(); if (btn.disabled) return; btn.disabled = true; const lbl = btn.firstChild, old = lbl.textContent; lbl.textContent = T.dlBusy;
  try {
    const { buildPdf } = await import('./doc.js');
    const lang = share.lang === 'en' ? 'en' : 'ar', P = now.project, disc = Object.fromEntries(rows.map(r => [r.u.code, r.disc]));
    const blob = await buildPdf(rows.map(r => ({ u: r.u, ents: r.ents })), { name: share.name, northDeg: P.plan?.northDeg || 0, locLabel, discPct: c => disc[c] || 0, thumb: u => drawPlanThumb(u, { geometry, plan: P.plan, lang, w: 700, base: '/' }) });
    const url = URL.createObjectURL(blob), a = h('a', { href: url, download: `iSALES-${share.name.replace(/\s+/g, '-')}.pdf` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (e) { console.warn(e); alert(T.dlFail); }
  btn.disabled = false; lbl.textContent = old;
}

/* ---------- live refresh ---------- */
load();
setInterval(() => { if (!document.hidden && share) load(); }, 30000);
addEventListener('focus', () => share && load()); document.addEventListener('visibilitychange', () => { if (!document.hidden && share) load(); });
