import { h, countTo } from './dom.js';
import { t, getLang } from '../i18n.js';
import { planName } from '../core/plan.js';
import { state, data, set, floorUnits, plansOf } from '../store.js';
import { money, nf, iso } from '../core/format.js';
import { latinDigits } from '../core/text.js';
import { notice, formDlg } from './dialog.js';
import { perm } from '../core/permissions.js';
import { customQuote, maxExtraAmt, listPrice, customTotal } from '../core/pricing.js';
import { miniPlan } from './planView.js';
import { openComparison } from './comparison.js';
import { planOf, entryInfo, FREQ, defaultPickId, orderedPicks, locLabel } from './planinfo.js';
import { ppmFor, discountPct, empDisc, setEmpDisc } from '../data/db.js';
import { effStatus } from '../data/db.js';

export { planOf };
const plans = u => u ? data.project.plans.filter(p => ppmFor(u, p.id) > 0) : data.project.plans; // plans with no price for this unit are hidden
const flat = (...k) => k.flat(Infinity).filter(x => x != null && x !== false);
const planTab = p => p.kind === 'cash' ? [planName(p, getLang()) || t().cash, t().downPct(100)] : [planName(p, getLang()) || t().years(p.years), t().downPct(p.down)];

/* ---------- shortlist + picked plans (one source of truth for unit panel and shortlist) ---------- */
export const inShortlist = code => state.shortlist.some(x => x.code === code);
const picks = code => (state.picks[code] ||= []);
const hasPick = (code, id) => picks(code).some(p => p.id === id);
const pop = () => document.querySelector('.tbtn.star .badge')?.classList.add('pop');
/** Reserved / sold units can never be shortlisted or sent: show a warning instead. */
export function blockIfUnavailable(code) {
  const u = data.units[code]; if (effStatus(u) === 'available') return false;
  const T = t(); notice(T.unavailTitle, `${code}: ` + T.unavailMsg(T[effStatus(u)])); return true;
}
export function toggleShort(code) {
  const i = state.shortlist.findIndex(x => x.code === code);
  if (i < 0 && blockIfUnavailable(code)) return;
  if (i >= 0) { state.shortlist.splice(i, 1); delete state.picks[code]; }
  else { if (!picks(code).length) picks(code).push({ id: defaultPickId() }); state.shortlist.push({ code }); pop(); }
  set({});
}
function togglePick(code, id) {
  const l = picks(code), i = l.findIndex(p => p.id === id);
  if (i >= 0) { if (l.length === 1) return; l.splice(i, 1); }
  else l.push(id === 'custom' ? { id, cp: structuredClone(state.cp) } : { id });
  set({});
}
export const sendToClient = () => { if (!perm(data.user, 'sendToClient')) return notice(t().noSendTitle, t().noSendMsg); if (state.shortlist.some(x => blockIfUnavailable(x.code))) return; openComparison(); };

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

const unitHead = (u, code) => { const T = t();
  return h('div.uh', {}, h('b.code.num', {}, code), h('span.fname', {}, T.floorNames[u.floor]), h('span.status-badge.st-' + effStatus(u), {}, T[effStatus(u)])); };
/** key / value line: value (white) then an optional gold note at the end */
const kv = (label, value, note) => h('div.kv', {}, h('span', {}, label), h('div.vv', {}, h('b.num', {}, iso(String(value))), note ? h('em', {}, note) : null));

/* ---------- registered plan details (read-only: fixed by the dashboard) ---------- */
function planCard(u, e) {
  const T = t(), i = entryInfo(u, e), q = i.q;
  return h('div.pcard', {}, h('div.pc-h', {}, h('b', {}, i.name), h('span', {}, i.sub)),
    kv(T.total, money(q.total)),
    ...(!q.cash ? [kv(T.downPay, money(q.down), q.downPct + '%'), ...(q.payments || []).map(x => kv(x.name, money(x.each), x.mode === 'every' ? `× ${x.count} · ${FREQ()[x.every]}` : (x.due || ''))), ...(q.count ? [kv(T.installment, money(q.installment), FREQ()[i.freq]), kv(T.instalments, T.nInst(q.count))] : [kv(T.noInst, ''), ...(q.rest > 0 ? [kv(T.remaining, money(q.rest))] : [])])] : []),
    q.maint ? kv(T.maint, money(q.maint.amt), q.maint.due) : null);
}

/* ---------- custom plan builder (rules come from the dashboard) ---------- */
function customBuilder(u, code) {
  const T = t(), C = data.project.customPlan, ex = C.extras, F = data.project.frequencies;
  const entry = () => picks(code).find(p => p.id === 'custom'), cp = () => entry()?.cp ?? state.cp;
  const root = h('div.cbuilder'), sum = h('div.csum');
  const sync = () => { if (entry()) state.cp = structuredClone(entry().cp); };
  const chip = (label, on, fn) => h('button.pill' + (on ? '.on' : ''), { onclick: fn }, label);
  const seg = (mode, fn) => h('div.seg', {}, [['pct', T.byPct], ['amt', T.byAmt]].map(([m, l]) => h('button' + (mode === m ? '.on' : ''), { onclick: () => fn(m) }, l)));
  /** typed = a percentage slider: its value is a button; a tap turns it into a field where an exact value can be typed (clamped to the slider's range and step). */
  const sliderRow = (label, min, max, step, val, fmt, on, typed) => { const dv = typed ? h('button.num.numedit', { type: 'button', title: T.typeValue, 'aria-label': T.typeValue }, fmt(val)) : h('b.num', {}, fmt(val)), inp = h('input', { type: 'range', min, max, step, value: val });
    const paint = () => inp.style.setProperty('--p', ((inp.value - min) / ((max - min) || 1) * 100) + '%'); paint();
    inp.addEventListener('input', () => { paint(); dv.textContent = fmt(+inp.value); on(+inp.value); });
    if (typed) dv.addEventListener('click', () => { const f = h('input.numin.sm.numtype', { type: 'text', inputmode: 'decimal', dir: 'ltr', value: String(+inp.value), 'aria-label': T.typeValue }); let fin = false;
      const commit = ok => { if (fin) return; fin = true; if (ok) { const x = parseFloat(latinDigits(f.value).replace(',', '.')); if (isFinite(x)) { const v = Math.min(max, Math.max(min, Math.round(x / step) * step)), r = Math.round(v * 100) / 100; inp.value = r; paint(); dv.textContent = fmt(r); on(r); } } f.replaceWith(dv); };
      f.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(true); } else if (e.key === 'Escape') commit(false); }); f.addEventListener('blur', () => commit(true)); dv.replaceWith(f); f.focus(); f.select(); });
    return h('div.slider-row', {}, h('div.top', {}, h('span', {}, label), dv), inp); };
  const numRow = (label, val, on) => { const inp = h('input.numin', { type: 'text', inputmode: 'numeric', value: val ? nf(val) : '', placeholder: T.amountPh });
    inp.addEventListener('input', () => { const v = +inp.value.replace(/[^\d]/g, ''); on(v); });
    inp.addEventListener('blur', () => { inp.value = inp.value ? nf(+inp.value.replace(/[^\d]/g, '')) : ''; });
    return h('div.slider-row', {}, h('div.top', {}, h('span', {}, label), h('b', {}, T.egp)), inp); };
  const quoteNow = () => customQuote(u, cp(), C, F);
  function drawSum() {
    const q = quoteNow(), c = cp();
    sum.replaceChildren(...flat(kv(T.total, money(q.total)), kv(T.downPay, money(q.down), q.downPct + '%'),
      q.cash ? h('div.sub', {}, T.customCash) : [
        q.extraCount ? kv(`${T.extraEvery[c.extra.kind]} (${T.nPay(q.extraCount)})`, money(q.extraAmt), T.perPay) : null,
        kv(T.installment, money(q.installment), FREQ()[c.freq]), kv(T.instalments, T.nInst(q.count))],
      q.maint ? kv(T.maint, money(q.maint.amt), q.maint.due) : null));
  }
  function draw() {
    const c = cp(), total = customTotal(u, c, C), q = quoteNow();
    const head = h('div.cb-h', {}, h('b', {}, T.customTitle), h('button.pill' + (entry() ? '.on' : ''), { onclick: () => togglePick(code, 'custom') }, entry() ? T.picked : T.selectIt));
    const yearsEl = sliderRow(T.yearsLbl, C.years.min, C.years.max, 1, c.years, v => T.years(v), v => { c.years = v; sync(); drawSum(); });
    const downEl = [h('div.sub.rowsp', {}, T.downPay, seg(c.downMode, m => { c.downMode = m; if (m === 'amt') c.downAmt = quoteNow().down; sync(); draw(); })),
      c.downMode === 'amt' ? numRow('', c.downAmt, v => { c.downAmt = v; sync(); drawSum(); })
        : sliderRow('', C.down.min, C.down.max, 1, c.downPct, v => v + '%', v => { c.downPct = v; sync(); drawSum(); }, true)];
    let extraEl = [];
    if (c.extra) {
      const n = c.years * ex.perYear[c.extra.kind], maxAmt = Math.max(1, maxExtraAmt(u, c, C)), maxPct = Math.max(.5, Math.floor(maxAmt / total * 1000) / 10);
      c.extra.mode ||= 'pct';
      extraEl = [h('div.sub.rowsp', {}, T.eachPay, seg(c.extra.mode, m => { c.extra.mode = m; if (m === 'amt') c.extra.amt = quoteNow().extraAmt; sync(); draw(); })),
        c.extra.mode === 'amt' ? numRow('', c.extra.amt, v => { c.extra.amt = Math.min(v, maxAmt); sync(); drawSum(); })
          : sliderRow('', .5, maxPct, .5, Math.min(c.extra.pct, maxPct), v => v + '%', v => { c.extra.pct = v; sync(); drawSum(); }, true)];
    }
    root.replaceChildren(...flat(head,
      yearsEl, downEl,
      h('div.sub', {}, T.freqLbl), h('div.chips', {}, C.frequencies.map(f => chip(FREQ()[f], c.freq === f, () => { c.freq = f; sync(); draw(); }))),
      h('div.sub', {}, T.extraLbl), h('div.chips', {}, chip(T.none, !c.extra, () => { c.extra = null; sync(); draw(); }),
        ex.kinds.map(k => chip(T.extraKind[k], c.extra?.kind === k, () => { c.extra = { kind: k, mode: 'pct', pct: 5, amt: 0 }; sync(); draw(); }))),
      extraEl, sum));
    drawSum();
  }
  draw(); return root;
}

/** Employee discount: a small "%" button (only for employees with a max-discount allowance). Opens a field for the percentage up to their max; prices recalculate everywhere. */
function discBtn(code) {
  const T = t(), max = data.user?.perms.maxDiscountPct || 0; if (!(max > 0) || effStatus(data.units[code]) !== 'available') return null;
  return h('button.pill.sm.discbtn' + (empDisc[code] ? '.on' : ''), { title: T.discTitle, 'aria-label': T.discTitle, onclick: () => formDlg(T.discTitle, [
    { key: 'pct', label: `${T.discLbl} — ${T.discMax(max)}`, type: 'number', value: empDisc[code] || '' }],
    v => { const p = +v.pct || 0; if (p < 0 || p > max) return T.discBad(max); setEmpDisc(code, p); set({}); }, { okLabel: T.discOk }) }, '%');
}

/* ---------- unit details / price ---------- */
export function unitPanel(code, mode) {
  const T = t(), u = data.units[code], wrap = h('div.swap.unitp'), it = inShortlist(code);
  const actions = h('div.btn-row', {},
    h('button.btn' + (it ? '.danger' : '.primary'), { onclick: () => toggleShort(code) }, it ? T.removeShort : T.addShort),
    h('button.btn', { onclick: () => { if (!it) toggleShort(code); if (inShortlist(code)) sendToClient(); } }, T.sendClient));
  if (mode === 'unit') {
    const cards = h('div.cards3', {}, [[T.area, `${u.area}`, T.m2], [T.dims, `${u.dims[0]}×${u.dims[1]}`, ''], [T.position, locLabel(u), '']].map(([l, v, un], i) =>
      h('div.stat', { style: { animation: `fadeUp .4s ${i * .07}s var(--ease) both` } }, h('div.l', {}, l), h('div.v', {}, h('span' + (i === 2 ? '' : '.num'), {}, v), un ? h('small', {}, ' ' + un) : null))));
    wrap.append(unitHead(u, code), cards, h('div.sub', {}, T.activity), h('div.chips', {}, u.acts.map(a => h('span.pill', {}, T.actNames[a]))),
      h('button.btn.gold', { style: { marginTop: 'auto' }, onclick: () => set({ panel: 'price' }) }, T.priceAndPlans), actions);
    return wrap;
  }
  // price mode: ready plans on top (read-only details, multi-select); custom plan = its own button that slides a collapsed panel down
  const okPlans = plans(u), dp = defaultPickId();
  if (!picks(code).length && effStatus(u) === 'available') picks(code).push({ id: okPlans.some(p => p.id === dp) ? dp : (okPlans[0] || { id: dp }).id });
  const chosen = okPlans.filter(p => hasPick(code, p.id));
  const custom = data.user.perms.customPlan ? (() => {
    const box = h('div.cpbox' + (state.cpOpen ? '.open' : ''), {}, h('div.cpin', {}, customBuilder(u, code)));
    const btn = h('button.btn.cpbtn' + (state.cpOpen ? '.on' : ''), { onclick: () => { state.cpOpen = !state.cpOpen; box.classList.toggle('open', state.cpOpen); btn.classList.toggle('on', state.cpOpen); btn.querySelector('span').textContent = state.cpOpen ? T.customClose : T.customOpen; } },
      h('span', {}, state.cpOpen ? T.customClose : T.customOpen), h('i.chev'));
    if (state.cpScroll) { state.cpScroll = false; setTimeout(() => btn.scrollIntoView({ block: 'start', behavior: 'smooth' }), 120); }
    return [btn, box];
  })() : null;
  wrap.append(...flat(unitHead(u, code),
    h('div.pricebox', {}, h('div.sub.rowsp', {}, T.listPrice, discBtn(code)), h('div.price', {}, ...(discountPct(code) ? [h('s.was.num', {}, nf(listPrice(u))), ' '] : []), h('span.num', {}, nf(Math.round(listPrice(u) * (1 - discountPct(code) / 100)))), h('small', {}, T.egp)),
      discountPct(code) ? h('div.sub.disc', {}, T.discApproved(discountPct(code))) : null,
      h('div.sub', {}, `${u.area} ${T.m2} · ${locLabel(u)}`)),
    h('div.sub', {}, T.plansTitle),
    h('div.tabs', {}, okPlans.map(p => { const [a, b] = planTab(p); return h('button.tab' + (hasPick(code, p.id) ? '.on' : ''), { onclick: () => togglePick(code, p.id) }, h('span', {}, a), h('small', {}, b)); })),
    chosen.map(p => planCard(u, { id: p.id })),
    custom,
    h('button.btn.gold', { style: { marginTop: 'auto' }, onclick: () => set({ panel: 'unit' }) }, T.backUnit), actions));
  return wrap;
}

/* ---------- shortlist: choose which payment plans go to the client, per unit ---------- */
export function shortlistPanel() {
  const T = t(), list = state.shortlist, user = data.user;
  const wrap = h('div.swap.slp', {}, h('div.ph', {}, h('h2', {}, T.shortlist), list.length ? h('span.pill.teal', {}, T.toCompare(list.length)) : null));
  if (!list.length) wrap.append(h('div.empty', {}, T.emptyShort.split('\n').map((l, i) => [i ? h('br') : null, l])));
  for (const it of list) {
    const u = data.units[it.code], opts = [...plans(u).map(p => [p.id, planTab(p)[0]]), ...(user.perms.customPlan || hasPick(it.code, 'custom') ? [['custom', T.customShort]] : [])];
    wrap.append(h('div.sl-card', {},
      h('div.top', {}, h('div', {}, h('h4', {}, h('span.num', {}, it.code)), h('div.m', {}, `${T.floorNames[u.floor]} · ${u.area} ${T.meter} · ${locLabel(u)}`)), miniPlan(u)),
      h('div.sub', {}, T.pickPlans), h('div.chips', {}, opts.map(([id, label]) => h('button.pill' + (hasPick(it.code, id) ? '.on' : ''), { onclick: () => togglePick(it.code, id) }, label))),
      h('div.ent', {}, orderedPicks(plansOf(it.code)).map(e => { const i = entryInfo(u, e); const isC = e.id === 'custom'; return h('div.er' + (isC ? '.er-edit' : ''), isC ? { onclick: () => document.dispatchEvent(new CustomEvent('isales:editcustom', { detail: it.code })) } : {}, h('span', {}, `${i.name} · ${i.sub}`, isC ? ' ✎' : ''), h('b.num', {}, money(i.q.total))); })),
      h('button.rm', { onclick: () => toggleShort(it.code) }, '✕')));
  }
  wrap.append(h('div.btn-row', { style: { marginTop: 'auto' } }, h('button.btn.teal', { disabled: !list.length, onclick: () => openComparison() }, T.sendClient)));
  return wrap;
}
