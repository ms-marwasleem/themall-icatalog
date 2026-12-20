import { h, countTo } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n.js';
import { state, data, set, floorUnits } from '../store.js';
import { money, nf } from '../core/format.js';
import { quote, customQuote, listPrice, maxExtraPct } from '../core/pricing.js';
import { miniPlan } from './planView.js';
import { openComparison } from './comparison.js';
import { planOf, entryInfo } from './planinfo.js';

export { planOf };
const plans = () => data.project.plans;
const FREQ = () => ({ monthly: t().monthly, quarterly: t().quarterly, semi: t().semi });
const planTab = p => p.kind === 'cash' ? [t().cash, t().discount(p.discountPct)] : [t().years(p.years), t().downPct(p.down)];

/* ---------- shortlist data ---------- */
const sameEntry = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const inShortlist = code => state.shortlist.some(x => x.code === code);
const currentEntry = mode => mode === 'custom' ? { id: 'custom', cp: structuredClone(state.cp) }
  : mode === 'price' ? { id: state.planId, downPct: state.downPct, freq: state.freq } : { id: 'y5', downPct: null, freq: 'monthly' };
/** Add a unit (with the plan being viewed) or remove it. Returns nothing; re-renders. */
export function toggleShort(code, entry = currentEntry('unit')) {
  const it = state.shortlist.find(x => x.code === code);
  if (!it) state.shortlist.push({ code, plans: [entry] });
  else state.shortlist.splice(state.shortlist.indexOf(it), 1);
  set({}); document.querySelector('.tbtn.star .badge')?.classList.add('pop');
}
function addPlanTo(code, entry) {
  const it = state.shortlist.find(x => x.code === code), i = it.plans.findIndex(p => p.id === entry.id);
  if (i >= 0) it.plans[i] = entry; else it.plans.push(entry); set({});
}
export const sendToClient = () => openComparison();

/* ---------- floor summary (right panel when no unit selected) ---------- */
export function floorPanel() {
  const T = t(), us = floorUnits(state.floor), fl = data.project.floors.find(f => f.code === state.floor), areas = us.map(u => u.area);
  return h('div.swap', {},
    h('div.ph', {}, h('h2', {}, T.floorNames[state.floor]), h('span.letter-gold', {}, state.floor)),
    h('div.sub', {}, `${T.unitsN(us.length)} · ${T.areasFrom(Math.min(...areas), Math.max(...areas))}`),
    h('div.rows', {},
      h('div.row', {}, h('span', {}, T.restrooms), h('b.num', {}, fl.restrooms)),
      h('div.row', {}, h('span', {}, T.prayer), h('b.num', {}, fl.prayer)),
      h('div.row', {}, h('span', {}, T.escalators), h('b.num', {}, fl.escalators))),
    h('div.hint', {}, T.tapUnit));
}

/* ---------- unit details / price / custom ---------- */
const unitHead = (u, code) => { const T = t();
  return h('div.uh', {}, h('b.code.num', {}, code), h('span.fname', {}, T.floorNames[u.floor]), h('span.status-badge.st-' + u.status, {}, T[u.status])); };

export function unitPanel(code, mode) {
  const T = t(), u = data.units[code], wrap = h('div.swap.unitp');
  const entry = currentEntry(mode), it = state.shortlist.find(x => x.code === code);
  const exists = it && it.plans.some(p => sameEntry(p, entry)), partial = it && mode !== 'unit' && !exists;
  const actions = h('div.btn-row', {},
    h('button.btn.primary', { onclick: () => partial ? addPlanTo(code, entry) : toggleShort(code, entry) }, partial ? T.addPlan : it ? T.inShort : T.addShort),
    h('button.btn', { onclick: () => { if (!it) toggleShort(code, entry); sendToClient(); } }, T.sendClient));
  if (mode === 'unit') {
    const cards = h('div.cards3', {}, [[T.area, `${u.area}`, T.m2], [T.dims, `${u.dims[0]}×${u.dims[1]}`, ''], [T.position, u.front ? T.front : T.back, '']].map(([l, v, un], i) =>
      h('div.stat', { style: { animation: `fadeUp .4s ${i * .07}s var(--ease) both` } }, h('div.l', {}, l), h('div.v', {}, h('span' + (i === 2 ? '' : '.num'), {}, v), un ? h('small', {}, ' ' + un) : null))));
    wrap.append(unitHead(u, code), cards, h('div.sub', {}, T.activity), h('div.chips', {}, u.acts.map(a => h('span.pill', {}, T.actNames[a]))),
      h('button.btn.gold', { style: { marginTop: 'auto' }, onclick: () => set({ panel: 'price' }) }, T.priceAndPlans), actions);
    return wrap;
  }
  const priceEl = h('span.num'), priceBlock = () => h('div.pricebox', {}, h('div.price', {}, priceEl, h('small', {}, T.egp)),
    h('div.sub', {}, `${u.area} ${T.m2} · ${u.front ? T.front : T.back} · ${T.pricePerM} `, h('span.num', {}, nf(u.ppm2)), ` ${T.egp}`));
  const setPrice = (v, anim) => { priceEl.dataset.v ??= v; if (anim) countTo(priceEl, v, 450, nf); else priceEl.textContent = nf(v); };

  if (mode === 'custom') {
    const C = data.project.customPlan, cp = state.cp, ex = C.extras;
    const body = h('div.plan-card'), sum = h('div');
    const chip = (label, on, fn) => h('button.pill' + (on ? '.on' : ''), { onclick: fn }, label);
    const slider = (label, val, min, max, step, fn) => { const dv = h('b.num', {}, val.display), inp = h('input', { type: 'range', min, max, step, value: val.v });
      inp.style.setProperty('--p', ((val.v - min) / (max - min || 1) * 100) + '%');
      inp.addEventListener('input', () => { inp.style.setProperty('--p', ((+inp.value - min) / (max - min || 1) * 100) + '%'); dv.textContent = fn(+inp.value); });
      return h('div.slider-row', {}, h('div.top', {}, h('span', {}, label), dv), inp); };
    const quoteNow = () => customQuote(u, cp, C, data.project.frequencies);
    const drawSum = anim => { const q = quoteNow(); setPrice(q.total, anim); sum.replaceChildren(
      h('div.kv', {}, h('span', {}, T.down), h('b.num', {}, money(q.down))),
      q.extraCount ? h('div.kv', {}, h('span', {}, T.extraN(q.extraCount, T.extraKind[cp.extra.kind], q.extraAmt)), h('b.num', {}, money(q.extraTotal))) : null,
      h('div.kv', {}, h('span', {}, `${T.installment} (${FREQ()[cp.freq]})`), h('b.num', {}, money(q.installment))),
      h('div.kv.dim', {}, h('span', {}, `${q.count} ${T.installment}`), h('span', {}))); };
    const draw = () => {
      const maxX = cp.extra ? maxExtraPct(C, cp.years, cp.extra.kind) : 0;
      if (cp.extra && cp.extra.pct > maxX) cp.extra.pct = maxX;
      body.replaceChildren(
        h('div.sub', {}, T.yearsLbl), h('div.chips', {}, C.years.map(y => chip(T.years(y), cp.years === y, () => { cp.years = y; draw(); }))),
        slider(T.down, { v: cp.downPct, display: cp.downPct + '%' }, C.down.min, C.down.max, 1, v => { cp.downPct = v; drawSum(); return v + '%'; }),
        h('div.sub', {}, T.freqLbl), h('div.chips', {}, C.frequencies.map(f => chip(FREQ()[f], cp.freq === f, () => { cp.freq = f; draw(); }))),
        h('div.sub', {}, T.extraLbl), h('div.chips', {}, chip(T.none, !cp.extra, () => { cp.extra = null; draw(); }),
          ex.kinds.map(k => chip(T.extraKind[k], cp.extra?.kind === k, () => { cp.extra = { kind: k, pct: Math.min(cp.extra?.pct || 5, maxExtraPct(C, cp.years, k)) }; draw(); }))),
        cp.extra ? slider(T.extraAmt, { v: cp.extra.pct, display: cp.extra.pct + '%' }, .5, Math.max(.5, maxX), .5, v => { cp.extra.pct = v; drawSum(); return v + '%'; }) : null, sum);
      drawSum(true);
    };
    draw();
    wrap.append(unitHead(u, code), priceBlock(), h('div.sub', {}, T.customTitle), body,
      h('button.btn.gold', { style: { marginTop: 'auto' }, onclick: () => set({ panel: 'price' }) }, T.backPlans), actions);
    return wrap;
  }
  // price mode: ONLY the plans registered in the dashboard
  const slider = h('input', { type: 'range' }), dpEl = h('b'), tabs = h('div.tabs'), freqEl = h('div.chips'), downEl = h('b.num'), instEl = h('b.num'), instLbl = h('span');
  const inst = h('div.instbox', {}, h('div.slider-row', {}, h('div.top', {}, h('span', {}, T.down), dpEl), slider), freqEl,
    h('div.kv', {}, h('span', {}, T.down), downEl), h('div.kv', {}, instLbl, instEl));
  function refresh(anim) {
    const p = planOf(state.planId), q = quote(u, p, { downPct: state.downPct ?? p.down, freq: state.freq }, data.project.frequencies);
    setPrice(q.total, anim); inst.style.display = p.kind === 'cash' ? 'none' : '';
    if (p.kind !== 'cash') {
      slider.min = p.downMin; slider.max = p.downMax; slider.value = q.downPct; slider.style.setProperty('--p', ((q.downPct - p.downMin) / (p.downMax - p.downMin) * 100) + '%');
      dpEl.textContent = q.downPct + '%'; downEl.textContent = money(q.down); instLbl.textContent = `${T.installment} (${FREQ()[state.freq]})`; instEl.textContent = money(q.installment);
    }
  }
  const drawTabs = () => tabs.replaceChildren(...plans().map(p => { const [a, b] = planTab(p); return h('button.tab' + (p.id === state.planId ? '.on' : ''), { onclick: () => { state.planId = p.id; state.downPct = null; drawTabs(); refresh(true); } }, h('span', {}, a), h('small', {}, b)); }));
  const drawFreq = () => freqEl.replaceChildren(...Object.keys(FREQ()).map(f => h('button.pill' + (state.freq === f ? '.on' : ''), { onclick: () => { state.freq = f; drawFreq(); refresh(); } }, FREQ()[f])));
  slider.addEventListener('input', () => { state.downPct = +slider.value; refresh(); });
  drawTabs(); drawFreq(); refresh();
  wrap.append(unitHead(u, code), priceBlock(), h('div.plan-card', {}, h('div.sub', {}, T.plans), tabs, inst),
    data.user.perms.customPlan ? h('button.btn.gold', { onclick: () => set({ panel: 'custom' }) }, T.customPlan) : null, actions);
  return wrap;
}

/* ---------- shortlist: choose which payment plans go to the client, per unit ---------- */
export function shortlistPanel() {
  const T = t(), list = state.shortlist, user = data.user;
  const wrap = h('div.swap.slp', {}, h('div.ph', {}, h('h2', {}, T.shortlist), list.length ? h('span.pill.teal', {}, T.toCompare(list.length)) : null));
  if (!list.length) wrap.append(h('div.empty', {}, T.emptyShort.split('\n').map((l, i) => [i ? h('br') : null, l])));
  for (const it of list) {
    const u = data.units[it.code], has = id => it.plans.some(p => p.id === id);
    const toggle = id => { if (has(id)) { if (it.plans.length === 1) return; it.plans = it.plans.filter(p => p.id !== id); }
      else it.plans.push(id === 'custom' ? { id, cp: structuredClone(state.cp) } : { id, downPct: null, freq: 'monthly' }); set({}); };
    const opts = [...plans().map(p => [p.id, planTab(p)[0]]), ...(has('custom') || user.perms.customPlan ? [['custom', T.customShort]] : [])];
    wrap.append(h('div.sl-card', {},
      h('div.top', {}, h('div', {}, h('h4', {}, `${T.unit} `, h('span.num', {}, it.code)), h('div.m', {}, `${T.floorNames[u.floor]} · ${u.area} ${T.meter} · ${u.front ? T.front : T.back}`)), miniPlan(u)),
      h('div.sub', {}, T.pickPlans), h('div.chips', {}, opts.map(([id, label]) => h('button.pill' + (has(id) ? '.on' : ''), { onclick: () => toggle(id) }, label))),
      h('div.ent', {}, it.plans.map(e => { const i = entryInfo(u, e); return h('div.er', {}, h('span', {}, `${i.name} · ${i.sub}`), h('b.num', {}, money(i.q.total))); })),
      h('button.rm', { onclick: () => toggleShort(it.code) }, '✕')));
  }
  wrap.append(h('div.btn-row', { style: { marginTop: 'auto' } }, h('button.btn', { disabled: !list.length, onclick: () => openComparison('mail') }, T.email),
    h('button.btn.teal', { disabled: !list.length, onclick: () => openComparison() }, T.whatsapp)));
  return wrap;
}
