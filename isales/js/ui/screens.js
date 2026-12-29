import { h, s, countTo } from './dom.js';
import { homePhotos, autoCount, effStatus } from '../data/db.js';

import { icon } from './icons.js';
import { t, getLang } from '../i18n.js';
import { locLabel } from './planinfo.js';
import { compass } from './compass.js';
import { state, data, set, bounds, floorUnits } from '../store.js';
import { planView } from './planView.js';
import { floorPanel, unitPanel, shortlistPanel, toggleShort, inShortlist } from './panels.js';
import { filterUnits } from '../core/filters.js';
import { listPrice } from '../core/pricing.js';
import { money, millions, nf } from '../core/format.js';

const FLOORS = () => data.project.floors.map(f => f.code);
const legend = () => h('div.legend', {}, ['available', 'reserved', 'sold'].map(k => h('span.st-' + k, {}, h('i.dot'), t()[k])));
const lettersEl = (active, onPick, enabled = FLOORS()) => h('div.letters', {}, ['R', ...(FLOORS().includes('2') ? [] : ['2']), ...[...FLOORS()].reverse(), 'P'].map(c =>
  h('button' + (active.includes(c) ? '.on' : ''), { disabled: !FLOORS().includes(c) || !enabled.includes(c), onclick: () => onPick(c) }, c)));

/** Phone portrait: a grab bar at the top of the data panel. Drag up = the panel grows over the plan; drag down (or tap) = back to its place. */
function panelGrab(panel, content) {
  const grab = h('div.pgrab', { role: 'button', 'aria-label': t().panelGrow }, h('i'));
  let y0 = null;
  const setXp = on => { content.classList.toggle('xp', on); grab.setAttribute('aria-expanded', String(on)); };
  grab.addEventListener('pointerdown', e => { y0 = e.clientY; grab.setPointerCapture(e.pointerId); });
  grab.addEventListener('pointerup', e => { if (y0 === null) return; const d = e.clientY - y0; y0 = null; setXp(Math.abs(d) < 8 ? !content.classList.contains('xp') : d < 0); });
  grab.addEventListener('pointercancel', () => { y0 = null; });
  const ensure = () => { if (panel.firstChild !== grab) panel.prepend(grab); };
  new MutationObserver(ensure).observe(panel, { childList: true }); ensure();
}

/* ---------------- HOME ---------------- */
export function home(content) {
  const T = t(), P = data.project; let i = 0;
  const slides = homePhotos().map((p, k) => h('div.slide' + (k ? '' : '.on'), { style: { backgroundImage: `url("${p.src}")` } }));
  const dots = homePhotos().map((_, k) => h('i' + (k ? '' : '.on')));
  const total = Object.keys(data.units).length;
  const tiles = P.highlights.map((x, k) => h('div.sc', { style: { animationDelay: .1 + k * .07 + 's' } }, h('div.top', {}, h('div.ic', { html: icon(x.icon) }), h('b.num', {}, String(x.id === 'units' && !x.manual ? autoCount(x.id) : x.n))), h('span', {}, x.name?.[getLang()] || x.name?.ar || T.hl[x.id] || '')));
  const el = h('div.home.screen', {}, h('div.slides', {}, slides), h('div.tilecol', {}, h('div.tilegrid', {}, tiles)),
    h('div.hero', {}, h('h1', {}, P.name), h('div.gl'), h('p', {}, `${T.tagline} · ${T.unitsN(total)}`)), h('div.dots', {}, dots));
  const timer = setInterval(() => { slides[i].classList.remove('on'); dots[i].classList.remove('on'); i = (i + 1) % slides.length; slides[i].classList.add('on'); dots[i].classList.add('on'); }, 5000);
  content.append(el); return { update() {}, destroy: () => clearInterval(timer) };
}

/* ---------------- GALLERY ---------------- */
export function gallery(content) {
  const P = data.project, n = P.photos.length, rtl = () => document.documentElement.dir === 'rtl'; let i = 0, dx = 0, drag = null;
  const track = h('div.track', {}, P.photos.map((p, k) => h('img', { src: p.src, alt: '', draggable: 'false', loading: k < 2 ? 'eager' : 'lazy' })));
  if (rtl()) track.append(...[...track.children].reverse()); // first photo on the right: swipe right = next
  const count = h('div.count'), thumbs = h('div.thumbs', {}, P.photos.map((p, k) => h('button', { onclick: () => go(k) }, h('img', { src: p.src, loading: 'lazy', draggable: 'false' }))));
  const main = h('div.main', {}, track, count);
  const pos = () => rtl() ? n - 1 - i : i;
  function draw(anim = true) {
    track.style.transition = anim ? 'transform .45s var(--ease)' : 'none';
    track.style.transform = `translateX(calc(${-pos() * 100}% + ${dx}px))`;
    count.textContent = `${i + 1} / ${n}`;
    [...thumbs.children].forEach((b, k) => b.classList.toggle('on', k === i));
    thumbs.children[i]?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }
  const go = k => { i = Math.max(0, Math.min(n - 1, k)); dx = 0; draw(); };
  main.addEventListener('pointerdown', e => { drag = { x: e.clientX, id: e.pointerId }; main.setPointerCapture(e.pointerId); });
  main.addEventListener('pointermove', e => { if (!drag) return; dx = e.clientX - drag.x; draw(false); });
  const end = () => { if (!drag) return; const d = dx, w = main.clientWidth; drag = null; dx = 0;
    if (Math.abs(d) > Math.min(80, w / 6)) go(i + ((d > 0) === rtl() ? 1 : -1)); else draw(); };
  main.addEventListener('pointerup', end); main.addEventListener('pointercancel', end);
  draw(false); content.append(h('div.gallery.screen', {}, main, thumbs)); return { update() {} };
}

/* ---------------- LOCATION ---------------- */
const KM = { mosque: 'mosque', school: 'school', metro: 'metro', hospital: 'hospital', club: 'club', pin: 'pin' };
const lmName = l => l.name?.[getLang()] || l.name?.ar || '';
export function location(content) {
  const P = data.project, T = t(); let sel = null;
  const stage = h('div.loc'), panel = h('div.panel');
  content.classList.add('with-panel', 'locscreen'); content.append(h('div.screen-wrap', {}, panel, h('div'), stage)); panelGrab(panel, content);
  content.children[0].children[1].className = 'letters'; content.children[0].children[1].style.visibility = 'hidden';
  function draw() {
    const pin = P.mapPin, lm = P.landmarks.find(l => l.id === sel);
    const route = lm ? (() => { const mx = (pin.x + lm.x) / 2 + (lm.y - pin.y) * .15, my = (pin.y + lm.y) / 2 - (lm.x - pin.x) * .15; const len = 6000;
      return s('svg', { class: 'route', viewBox: '0 0 100 100', preserveAspectRatio: 'none' }, s('path', { class: 'route-line', style: `--len:${len}`, 'vector-effect': 'non-scaling-stroke', d: `M${pin.x} ${pin.y} Q${mx} ${my} ${lm.x} ${lm.y}` })); })() : null;
    stage.replaceChildren(h('div.mapimg', { style: { backgroundImage: `url(${data.project.mapImage || 'assets/photos/map.webp'})` } }), route, compass(0, 'map'),
      ...P.landmarks.map(l => h('button.lm' + (l.id === sel ? '.on' : ''), { style: { left: l.x + '%', top: l.y + '%' }, onclick: () => { sel = l.id; draw(); } }, h('div.ic', { html: icon(KM[l.kind] || 'pin') }), h('span', {}, lmName(l)))),
      h('div.pin', { style: { left: pin.x + '%', top: pin.y + '%' } }, h('div.c', { style: { backgroundImage: 'url(assets/photos/cover.webp)' } }), h('span', {}, P.name)),
      lm ? h('div.dist', { style: { left: lm.x + '%', top: lm.y + '%' } }, T.by_car(lm.km, lm.min)) : null);
    const dist = stage.querySelector('.dist');
    if (dist) requestAnimationFrame(() => { // keep the info popup inside the map
      const W = stage.clientWidth, H = stage.clientHeight, w = dist.offsetWidth, hh = dist.offsetHeight, m = 6;
      dist.style.left = Math.max(m, Math.min(dist.offsetLeft, W - w - m)) + 'px';
      dist.style.top = Math.max(m, Math.min(dist.offsetTop, H - hh - m)) + 'px';
    });
    panel.replaceChildren(h('div.swap', {}, h('div.ph', {}, h('h2', {}, T.nearby)), h('div.rows', {}, P.landmarks.map(l =>
      h('button.lm-row' + (l.id === sel ? '.on' : ''), { onclick: () => { sel = l.id; draw(); } }, h('span', { html: icon(KM[l.kind] || 'pin') }), lmName(l), h('span.d.num', {}, `${l.km} ${T.by_car(0, 0).includes('كم') ? 'كم' : 'km'}`))))));
  }
  draw(); return { update: draw };
}

/* ---------------- FLOORS ---------------- */
export function floors(content) {
  content.classList.add('with-panel', 'floors');
  const plan = {}; let sig = '';
  const planWrap = h('div.plan-wrap'), filters = h('div.filters'), stage = h('div.stage.fl', {}, filters, planWrap), panel = h('div.panel'); let letters = h('div');
  content.append(h('div.screen-wrap', {}, panel, letters, stage)); panelGrab(panel, content);
  const match = u => (!state.fstatus || effStatus(u) === state.fstatus) && (!state.fact || u.acts.includes(state.fact));
  const toggle = (k, v) => set({ [k]: state[k] === v ? null : v, selected: null, panel: 'floor' });
  function drawFilters(us) {
    const T = t(), acts = [...new Set(us.flatMap(u => u.acts))];
    filters.replaceChildren(
      h('div.fline', {}, ['available', 'reserved', 'sold'].map(k => h('button.fb.st-' + k + (state.fstatus === k ? '.on' : ''), { onclick: () => toggle('fstatus', k) }, h('i.dot'), h('span', {}, T.fst[k]), h('b.num', {}, String(us.filter(u => effStatus(u) === k).length))))),
      acts.length ? h('div.fline', {}, acts.map(a => h('button.fb' + (state.fact === a ? '.on' : ''), { onclick: () => toggle('fact', a) }, h('span', {}, T.actNames[a] || a)))) : null);
  }
  /** landscape: the filter rows start exactly where the ruler starts (its inline-start edge) */
  function alignFilters() {
    stage.style.removeProperty('--fl-off'); const lt = content.querySelector('.letters'); if (!lt || !lt.offsetWidth || matchMedia('(max-width:760px)').matches) return;
    const rtl = getComputedStyle(content).direction === 'rtl', a = lt.getBoundingClientRect(), b = stage.getBoundingClientRect();
    stage.style.setProperty('--fl-off', (rtl ? b.right - a.right : a.left - b.left) + 'px');
  }
  addEventListener('resize', () => stage.isConnected && alignFilters());
  function update() {
    const f = state.floor, us = floorUnits(f), filtering = state.fstatus || state.fact;
    if (!plan[f] || plan.cur !== f) { planWrap.replaceChildren(compass(data.project.plan?.northDeg || 0), (plan[f] = plan[f] || planView(f, { onPick: code => set(code ? { selected: code, panel: 'unit', showShortlist: false, fstatus: null, fact: null } : { selected: null, panel: 'floor', showShortlist: false }) })).el); plan.cur = f; }
    plan[f].update(u => ({ opacity: u.code === state.selected ? 1 : filtering ? (match(u) ? .9 : .1) : state.selected ? .15 : .22, selected: u.code === state.selected }));
    drawFilters(us);
    const l2 = lettersEl([f], c => set({ floor: c, selected: null, panel: 'floor', showShortlist: false, fstatus: null, fact: null })); letters.replaceWith(l2); letters = l2; alignFilters();
    const key = [state.showShortlist, state.selected, state.panel, f, JSON.stringify(state.shortlist), JSON.stringify(state.picks), t().home, state.selected && data.units[state.selected].status].join('|');
    if (key !== sig) { sig = key; panel.replaceChildren(state.showShortlist ? shortlistPanel() : state.selected ? unitPanel(state.selected, state.panel) : floorPanel()); }
  }
  update(); return { update };
}

/* ---------------- CALCULATOR ---------------- */
export function calc(content) {
  content.classList.add('with-panel', 'wide');
  const F = state.filters, T0 = () => t();
  const plans = {}; let zoom = null, picked = null, sig = '', bubble = null;
  const stage = h('div.stage.cst'), panel = h('div.panel'), rail = h('div.rail'); const tilesEl = h('div.tiles'), tbox = h('div.tbox');
  let showTable = false;
  stage.append(tbox, tilesEl);
  content.append(h('div.screen-wrap', {}, panel, rail, stage)); panelGrab(panel, content);
  const results = () => filterUnits(data.units, F, data.project.plans.filter(p => F.years == null || p.years === F.years));
  const chip = (label, on, fn) => h('button.pill' + (on ? '.on' : ''), { onclick: fn }, label);
  const fmtM = v => millions(v);

  function dual(min, max, val, onchange, step) {
    const a = h('input', { type: 'range', min, max, step, value: val[0] }), b = h('input', { type: 'range', min, max, step, value: val[1] }), fill = h('div.fill');
    const paint = () => { const lo = +a.value, hi = +b.value; fill.style.left = ((lo - min) / (max - min) * 100) + '%'; fill.style.right = (100 - (hi - min) / (max - min) * 100) + '%'; };
    const upd = () => { let lo = +a.value, hi = +b.value; if (lo > hi) [lo, hi] = [hi, lo]; paint(); onchange([lo, hi]); };
    a.addEventListener('input', upd); b.addEventListener('input', upd); paint();
    return h('div.dual', {}, h('div.track'), fill, a, b);
  }
  function buildPanel() {
    const T = T0(), res = results();
    const badge = h('span.pill.teal.num-badge', {}, T.matching(res.length));
    const priceLbl = h('span.tiny.num'), areaLbl = h('span.tiny.num');
    const lab = () => { priceLbl.textContent = `${fmtM(F.price[0])} - ${fmtM(F.price[1])} ${T.million}`; areaLbl.textContent = `${F.area[0]} - ${F.area[1]} ${T.meter}`; };
    lab();
    const refreshOnly = () => { lab(); badge.textContent = T.matching(results().length); drawStage(); };
    const actChips = Object.keys(T.actNames), floorsC = FLOORS();
    const rowsEl = h('div.swap', { style: { gap: '1.4rem' } },
      h('div.ph', {}, h('h2', {}, T.calcTitle), badge),
      h('div.fl.sl', {}, h('label', {}, T.price), dual(bounds.price[0], bounds.price[1], F.price, v => { F.price = v; refreshOnly(); }, 50000), priceLbl),
      h('div.fl.sl', {}, h('label', {}, T.area), dual(bounds.area[0], bounds.area[1], F.area, v => { F.area = v; refreshOnly(); }, 1), areaLbl),
      h('div.fl', {}, h('label', {}, T.floor), h('div.chips', {}, chip(T.all, !F.floor, () => { F.floor = null; zoom = null; redraw(); }), floorsC.map(c => chip(c, F.floor === c, () => { F.floor = c; zoom = null; redraw(); })))),
      h('div.fl', {}, h('label', {}, T.position), h('div.chips', {}, chip(T.all, !F.pos, () => { F.pos = null; redraw(); }), ...data.project.locations.map(l => chip(l[getLang()] || l.ar, F.pos === l.id, () => { F.pos = l.id; redraw(); })))),
      h('div.fl', {}, h('label', {}, T.activity), h('div.chips', {}, chip(T.all, !F.acts.size, () => { F.acts.clear(); redraw(); }), actChips.map(a => chip(T.actNames[a], F.acts.has(a), () => { F.acts.has(a) ? F.acts.delete(a) : F.acts.add(a); redraw(); })))));
    return rowsEl;
  }
  const redraw = () => { panel.replaceChildren(buildPanel()); drawStage(); };
  function drawStage() {
    const T = t(), res = results(), fl = [...new Set(res.map(u => u.floor))], shown = zoom ? [zoom] : fl;
    drawTable(res);
    tilesEl.className = 'tiles n' + Math.max(1, shown.length); bubble?.remove();
    tilesEl.replaceChildren(...shown.map(f => {
      const pv = planView(f, { marks: false, onPick: async code => { picked = code && res.some(u => u.code === code) ? code : null; paint(); } });
      const tile = h('div.tile', {}, pv.el, h('div.fb', {}, f)); tile._pv = pv; tile._f = f; return tile;
    }));
    paint();
    const lt = lettersEl(shown, c => { zoom = zoom === c ? null : c; picked = null; drawStage(); }, fl.length ? fl : FLOORS());
    rail.replaceChildren(h('button.tblbtn' + (showTable ? '.on' : ''), { title: T.unitCol, html: icon('table'), onclick: () => { showTable = !showTable; if (!showTable) zoom = F.floor || null; drawStage(); } }), lt);
  }
  function drawTable(res) {
    const T = t(); stage.classList.toggle('withtable', showTable); tbox.hidden = !showTable; if (!showTable) return;
    tbox.replaceChildren(h('table.res-table', {}, h('thead', {}, h('tr', {}, [T.unitCol, T.floor, T.area, T.price].map(x => h('th', {}, x)))),
      h('tbody', {}, res.map(u => h('tr.rr' + (u.code === picked ? '.on' : ''), { onclick: () => { picked = u.code; zoom = u.floor; drawStage(); } },
        h('td.cd.num', {}, u.code), h('td.num', {}, u.floor), h('td', {}, `${u.area} ${T.meter}`), h('td.pr', {}, `${millions(listPrice(u))} ${T.million}`))))));
    if (!res.length) tbox.append(h('div.empty', {}, T.matching(0)));
  }
  async function paint() {
    const res = results(), set_ = new Set(res.map(u => u.code));
    for (const tile of tilesEl.children) tile._pv.update(u => set_.has(u.code) ? { opacity: u.code === picked ? 1 : .5, selected: u.code === picked } : { opacity: 0 });
    bubble?.remove(); bubble = null;
    if (picked) {
      const tile = [...tilesEl.children].find(x => x._f === data.units[picked].floor); if (!tile) return;
      const u = data.units[picked], T = t(), rc = await tile._pv.rect(picked, stage);
      const inS = inShortlist(picked);
      bubble = h('div.bubble', { style: { visibility: 'hidden' } }, h('div.bh', {}, h('b.num', {}, picked), h('span.status-badge.st-' + effStatus(u), {}, T[effStatus(u)])),
        h('div.bl', {}, `${u.area} ${T.m2} · ${locLabel(u)}`), h('div.bp', {}, money(listPrice(u))), h('div.bl', {}, u.acts.map(a => T.actNames[a]).join(' · ')),
        h('button.btn' + (inS ? '.danger' : '.primary'), { onclick: () => { toggleShort(picked); paint(); } }, inS ? T.removeShort : T.addShort));
      stage.append(bubble);
      const bw = bubble.offsetWidth, bh = bubble.offsetHeight, sw = stage.clientWidth, sh = stage.clientHeight, g = 14, cx = (rc.l + rc.r) / 2, cy = (rc.t + rc.b) / 2;
      const cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      const cands = [[rc.r + g, cl(cy - bh / 2, 0, sh - bh)], [rc.l - g - bw, cl(cy - bh / 2, 0, sh - bh)], [cl(cx - bw / 2, 0, sw - bw), rc.t - g - bh], [cl(cx - bw / 2, 0, sw - bw), rc.b + g]];
      const fits = ([x, y]) => x >= 0 && y >= 0 && x + bw <= sw && y + bh <= sh;
      const [bx, by] = cands.find(fits) || cands.map(([x, y]) => [cl(x, 0, sw - bw), cl(y, 0, sh - bh)]).sort((a, b) => overlap(a) - overlap(b))[0];
      function overlap([x, y]) { const ox = Math.max(0, Math.min(x + bw, rc.r) - Math.max(x, rc.l)), oy = Math.max(0, Math.min(y + bh, rc.b) - Math.max(y, rc.t)); return ox * oy; }
      Object.assign(bubble.style, { left: bx + 'px', top: by + 'px', visibility: '' });
    }
  }
  redraw(); return { update() { /* keep local state; refresh on live data change */ if (sig !== t().home + JSON.stringify(Object.values(data.units).map(u => effStatus(u)))) { sig = t().home + JSON.stringify(Object.values(data.units).map(u => effStatus(u))); redraw(); } } };
}
export { shortlistPanel };
export { account } from './account.js';
