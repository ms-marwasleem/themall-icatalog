import { h, countTo } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n.js';
import { state, data, set, emit, floorUnits } from '../store.js';
import { money, nf } from '../core/format.js';
import { quote, listPrice } from '../core/pricing.js';
import { allowedStatuses } from '../core/permissions.js';
import { miniPlan } from './planView.js';
import { openComparison } from './comparison.js';

const plans = () => data.project.plans;
export const planOf = id => plans().find(p => p.id === id);
const planLabel = (p, q) => p.kind === 'cash' ? [t().cash, t().discount(p.discountPct)] : [t().years(p.years), t().downPct(q ? q.downPct : p.down)];

export function addToShortlist(code, planId = state.planId, downPct = state.downPct, freq = state.freq) {
  const i = state.shortlist.findIndex(x => x.code === code);
  if (i >= 0) state.shortlist.splice(i, 1);
  else state.shortlist.push({ code, planId, downPct, freq });
  set({}); document.querySelector('.tbtn.star .badge')?.classList.add('pop');
}
export const inShortlist = code => state.shortlist.some(x => x.code === code);
export const sendToClient = () => openComparison();

/* ---------- floor summary ---------- */
export function floorPanel() {
  const T = t(), us = floorUnits(state.floor), cnt = s => us.filter(u => u.status === s).length, fl = data.project.floors.find(f => f.code === state.floor);
  const areas = us.map(u => u.area);
  return h('div.swap', {},
    h('div.ph', {}, h('h2', {}, T.floorNames[state.floor]), h('span.letter-gold', {}, state.floor)),
    h('div.sub', {}, `${T.unitsN(us.length)} · ${T.areasFrom(Math.min(...areas), Math.max(...areas))}`),
    h('div.cards3', {}, ['available', 'reserved', 'sold'].map((s, i) =>
      h('div.stat.st-' + s, { style: { animation: `fadeUp .45s ${i * .08}s var(--ease) both` } }, h('div.l', {}, h('i.dot'), T[s]), h('div.v.num', {}, String(cnt(s)))))),
    h('div.rows', {},
      h('div.row', {}, h('span', {}, T.restrooms), h('b.num', {}, fl.restrooms)),
      h('div.row', {}, h('span', {}, T.prayer), h('b.num', {}, fl.prayer)),
      h('div.row', {}, h('span', {}, T.escalators), h('b.num', {}, fl.escalators))),
    h('div.hint', {}, T.tapUnit));
}

/* ---------- unit details / price ---------- */
export function unitPanel(code, mode) {
  const T = t(), u = data.units[code], user = data.user;
  const wrap = h('div.swap');
  const head = h('div.ph', {}, h('div.sub', {}, `${T.floorNames[u.floor]} · ${T.unit} `, h('span.num', {}, code)), h('span.status-badge.st-' + u.status, {}, T[u.status]));
  const perm = allowedStatuses(user).length ? h('div.perm', {}, h('span.sub', {}, T.setStatus + ':'), ['available', 'reserved', 'sold'].filter(s => allowedStatuses(user).includes(s)).map(s =>
    h('button.pill' + (u.status === s ? '.on' : ''), { onclick: () => { u.status = s; emit(); } }, T[s]))) : h('div.sub', {}, T.noPerm);
  const cards = h('div.cards3', {},
    [[T.area, `${u.area}`, T.m2], [T.dims, `${u.dims[0]}×${u.dims[1]}`, ''], [T.position, u.front ? T.front : T.back, '']].map(([l, v], i) =>
      h('div.stat', { style: { animation: `fadeUp .4s ${i * .07}s var(--ease) both` } }, h('div.l', {}, l), h('div.v.num', { style: { fontSize: v.length > 5 ? '3rem' : '' } }, v))));
  const acts = h('div.chips', {}, u.acts.map(a => h('span.pill', {}, T.actNames[a])));
  const actions = h('div.btn-row', {},
    h('button.btn.primary', { onclick: () => addToShortlist(code, mode === 'price' ? state.planId : 'y5', mode === 'price' ? state.downPct : null) }, inShortlist(code) ? T.inShort : T.addShort),
    h('button.btn', { onclick: () => { if (!inShortlist(code)) addToShortlist(code); sendToClient(); } }, T.sendClient));
  if (mode === 'unit') {
    wrap.append(head, perm, h('div.big-unit.num', {}, code), cards, h('div.sub', {}, T.activity), acts,
      h('button.btn.gold', { style: { marginTop: 'auto' }, onclick: () => set({ panel: 'price' }) }, T.priceAndPlans), actions);
    return wrap;
  }
  // price mode
  const plan = () => planOf(state.planId), priceEl = h('span.num'), downEl = h('b.num'), instEl = h('b.num'), slider = h('input', { type: 'range' }), dpEl = h('b'), tabs = h('div.tabs'), freqEl = h('div.chips');
  const inst = h('div', {}, h('div.slider-row', {}, h('div.top', {}, h('span', {}, T.down), dpEl), slider), freqEl,
    h('div.kv', {}, h('span', {}, T.down), downEl), h('div.kv', {}, h('span', {}, T.installment), instEl));
  function refresh(anim) {
    const p = plan(), q = quote(u, p, { downPct: state.downPct ?? p.down, freq: state.freq }, data.project.frequencies);
    priceEl.dataset.v ??= q.total; if (anim) countTo(priceEl, q.total, 450, nf); else priceEl.textContent = nf(q.total);
    inst.style.display = p.kind === 'cash' ? 'none' : '';
    if (p.kind !== 'cash') {
      slider.min = p.downMin; slider.max = p.downMax; slider.value = q.downPct; slider.style.setProperty('--p', ((q.downPct - p.downMin) / (p.downMax - p.downMin) * 100) + '%');
      dpEl.textContent = q.downPct + '%'; downEl.textContent = money(q.down);
      instEl.textContent = money(q.installment) + ' / ' + { monthly: T.monthly, quarterly: T.quarterly, semi: T.semi }[state.freq];
    }
  }
  const drawTabs = () => { tabs.replaceChildren(...plans().map(p => { const [a, b] = planLabel(p); return h('button.tab' + (p.id === state.planId ? '.on' : ''), { onclick: () => { state.planId = p.id; state.downPct = null; drawTabs(); drawFreq(); refresh(true); } }, a, h('small', {}, b)); })); };
  const drawFreq = () => freqEl.replaceChildren(...['monthly', 'quarterly', 'semi'].map(f => h('button.pill' + (state.freq === f ? '.on' : ''), { onclick: () => { state.freq = f; drawFreq(); refresh(); } }, T[f])));
  slider.addEventListener('input', () => { state.downPct = +slider.value; refresh(); });
  drawTabs(); drawFreq(); refresh();
  wrap.append(head, h('div.ph', {}, h('div.big-unit.num', { style: { fontSize: '3.4rem' } }, code), h('div.sub', {}, `${u.area} ${T.m2} · ${u.front ? T.front : T.back}`)),
    h('div', {}, h('div.price', {}, priceEl, h('small', {}, T.egp)), h('div.sub', { style: { marginTop: '.6rem' } }, `${T.pricePerM} `, h('span.num', {}, nf(u.ppm2)), ` ${T.egp}`)),
    h('div.plan-card', {}, h('div.sub', {}, T.plans), tabs, inst), acts, actions);
  return wrap;
}

/* ---------- shortlist ---------- */
export function shortlistPanel() {
  const T = t(), list = state.shortlist;
  const wrap = h('div.swap', {}, h('div.ph', {}, h('h2', {}, T.shortlist), list.length ? h('span.pill.teal', {}, T.toCompare(list.length)) : null));
  if (!list.length) wrap.append(h('div.empty', {}, T.emptyShort.split('\n').map((l, i) => [i ? h('br') : null, l])));
  for (const it of list) {
    const u = data.units[it.code], p = planOf(it.planId), q = quote(u, p, { downPct: it.downPct ?? p.down, freq: it.freq }, data.project.frequencies);
    wrap.append(h('div.sl-card', {}, h('div', {},
      h('h4', {}, `${T.unit} `, h('span.num', {}, it.code)), h('div.m', {}, `${T.floorNames[u.floor]} · ${u.area} ${T.meter} · ${u.front ? T.front : T.back}`),
      h('div.p', {}, money(q.total) + ' · ' + planLabel(p, q)[0])), miniPlan(u), h('button.rm', { onclick: () => addToShortlist(it.code) }, '✕')));
  }
  wrap.append(h('div.btn-row', { style: { marginTop: 'auto' } }, h('button.btn', { disabled: !list.length, onclick: () => openComparison('mail') }, T.email),
    h('button.btn.teal', { disabled: !list.length, onclick: () => openComparison() }, T.whatsapp)));
  return wrap;
}
