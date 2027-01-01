import { currencyWord } from '../../core/currency.js';
import { h } from '../dom.js';
import { pageHead, tipHead, goLink } from './layout.js';
import { trashBtn } from './actionmenu.js';
import { dragSort } from './dragsort.js';
import { icon } from '../icons.js';
import { planName } from '../../core/plan.js';
import { db, saveMaintenance, savePlan, deletePlan, movePlan, reorderPlans, setDefaultPlan, isAdmin, can, planPayTotalPct } from '../../data/db.js';
import { dt, errMsg } from './dt.js';
import { toggle } from './toggle.js';
import { fld, numIn, txtIn, selIn, done } from './fields.js';
import { formDlg, ask, toast, askDelete } from '../dialog.js';
import { payCount } from '../../core/plan.js';
import { getLang } from '../../i18n.js';

const FREQ = ['monthly', 'quarterly', 'semi', 'none'];
/** Registered payment plans: add / edit / delete / reorder / default. Installment plans can carry named payments (one-time or recurring). No interest. */
export function plansPage({ user, redraw }) {
  const D = dt(), P = D.pl, admin = isAdmin(user), P_ = db.project;
  if (!can(user, 'plans')) return h('div.empty', {}, D.errors.denied);
  const save = (plan, mut) => { const c = JSON.parse(JSON.stringify(plan)); mut(c); const r = savePlan(user, c); if (r.err) { setTimeout(redraw, 0); return r; } return { msg: D.saved }; };
  const title = p => planName(p, getLang()) || (p.kind === 'cash' ? P.cash : P.yearsN(p.years)), mvBtn = (n, t, on, go) => { const b = h('button.ibtn.mvb', { type: 'button', title: t, 'aria-label': t, disabled: !on, onclick: go }); b.innerHTML = icon(n); return b; };
  const PAYF = ['quarterly', 'semi', 'yearly'];
  const payRow = (p, x, i) => h('div.payrow', {}, txtIn(x.name, v => save(p, c => c.payments[i].name = v), { w: '14rem', ph: P.payName }),
    selIn(x.mode, [['once', P.once], ['every', P.every]], v => { const r = save(p, c => { c.payments[i].mode = v; if (v === 'every') c.payments[i].every ||= 'yearly'; }); redraw(); return r; }),
    selIn(x.type || 'pct', [['pct', P.byPct], ['amt', P.byAmt]], v => { const r = save(p, c => { const y = c.payments[i]; y.type = v; if (v === 'amt') { y.amt ||= 10000; delete y.pct; } else { y.pct ||= 5; delete y.amt; } }); redraw(); return r; }),
    (x.type || 'pct') === 'pct' ? numIn(x.pct, v => save(p, c => c.payments[i].pct = v), { w: '7rem', suffix: P.payPct }) : numIn(x.amt, v => save(p, c => c.payments[i].amt = v), { w: '10rem', suffix: db.project.currency[getLang()] }),
    x.mode === 'once' ? txtIn(x.due || '', v => save(p, c => c.payments[i].due = v.trim()), { w: '24rem', ph: `${P.due} ${P.duePh}` }) : null,
    x.mode === 'every' ? [selIn(x.every || 'yearly', PAYF.map(f => [f, P.freqs[f]]), v => { const r = save(p, c => c.payments[i].every = v); redraw(); return r; }), h('small.dim', {}, P.autoTimes(payCount(x, p)))] : null,
    trashBtn({ what: x.name, run: () => { const r = save(p, c => c.payments.splice(i, 1)); done(r); redraw(); } }));
  const nm = p => { const n = p.name; return typeof n === 'string' ? { ar: n, en: '' } : { ar: n?.ar || '', en: n?.en || '' }; };
  const rename = (p, l, v) => save(p, c => { const n = nm(c); n[l] = v.trim(); if (n.ar || n.en) c.name = n; else delete c.name; });
  const card = (p, i, list) => {
    const isDef = db.project.defaultPlanId === p.id, restPct = p.kind === 'cash' ? 0 : Math.round((100 - p.down - planPayTotalPct(p)) * 100) / 100;
    return h('div.plcard' + (isDef ? '.on' : ''), { 'data-id': p.id },
      h('div.plh', {}, h('button.dgrip', { type: 'button', title: P.drag, 'aria-label': P.drag, html: icon('grip') }), h('b', {}, title(p)), h('span.sub', {}, p.kind === 'cash' ? P.cash : P.inst),
        h('div.acts.racts.plmv', {}, mvBtn('up', P.up, i > 0, () => movePlan(user, p.id, -1)), mvBtn('down', P.dn, i < list.length - 1, () => movePlan(user, p.id, 1)),
          trashBtn({ what: title(p), title: P.delTitle, msg: P.delMsg, run: () => { const r = deletePlan(user, p.id); r.err ? toast(errMsg(r.err), true) : toast(D.saved); } }))),
      h('div.pldef', {}, isDef ? h('span.pldef-on', {}, P.defOn) : (admin ? h('button.btn.sm', { type: 'button', onclick: () => { const r = setDefaultPlan(user, p.id); r.err ? toast(errMsg(r.err), true) : toast(D.saved); } }, P.makeDef) : null)),
      h('div.plbody', {}, fld(P.nameAr, txtIn(nm(p).ar, v => rename(p, 'ar', v), { w: '14rem', ph: p.kind === 'cash' ? 'كاش' : `${p.years} سنوات` })), fld(P.nameEn, txtIn(nm(p).en, v => rename(p, 'en', v), { w: '14rem', ph: p.kind === 'cash' ? 'Cash' : `${p.years} years`, dir: 'ltr' }))),
      p.kind === 'cash' ? h('div.estate', {}, h('span.sub', {}, P.cashNote))
        : h('div.plbody', {}, fld(P.years, numIn(p.years, v => save(p, c => c.years = Math.round(v)))), fld(P.down, numIn(p.down, v => save(p, c => c.down = v), { suffix: '%' })),
          fld(P.freq, selIn(p.freq, FREQ.map(f => [f, P.freqs[f]]), v => { const r = save(p, c => c.freq = v); redraw(); return r; }))),
      p.kind === 'cash' ? null : h('div.pays', {}, h('div.sub', {}, P.payments), p.freq === 'none' && Math.abs(restPct) > 0.01 ? h('div.warnline', {}, D.errors.plan100exact) : null,
        (p.payments || []).length ? p.payments.map((x, k) => payRow(p, x, k)) : h('div.sub.dim', {}, P.noPay),
        h('button.pill.sm', { onclick: () => { const r = save(p, c => { (c.payments ||= []).push({ id: 'x' + Date.now().toString(36), name: P.payName, mode: 'once', type: 'pct', pct: 5 }); }); r.err ? toast(errMsg(r.err), true) : redraw(); } }, '+ ' + P.addPay)));
  };
  const addBtn = h('button.btn.primary.sm', { onclick: () => formDlg(P.newTitle, [
    { key: 'kind', label: P.type, type: 'select', value: 'installment', options: [{ value: 'installment', label: P.inst }, { value: 'cash', label: P.cash }] },
    { key: 'years', label: P.years, type: 'number', value: 5 }, { key: 'down', label: P.down, type: 'number', value: 20 },
    { key: 'freq', label: P.freq, type: 'select', value: 'monthly', options: FREQ.map(f => ({ value: f, label: P.freqs[f] })) },
  ], v => { const plan = v.kind === 'cash' ? { kind: 'cash', years: 0 } : { kind: 'installment', years: Math.round(v.years), down: v.down, freq: v.freq, payments: [] };
    const r = savePlan(user, plan); if (r.err) return errMsg(r.err); toast(D.saved); }, { okLabel: D.add }) }, '+ ' + P.add);
  const box = h('div.plans', {}, pageHead(D.tabs.plans, P.hint, goLink('ppm'), addBtn), ...P_.plans.map(card));
  dragSort(box, { item: '.plcard', handle: '.dgrip', onDrop: ids => { const r = reorderPlans(user, ids); r.err ? toast(errMsg(r.err), true) : null; } });
  return box;
}

/** Maintenance payment (deposit): its own page, applies to every plan. Admin only. */
export function maintPage({ user, redraw }) {
  const D = dt(), P_ = db.project, admin = isAdmin(user);
  if (!admin) return h('div.empty', {}, D.errors.denied);
  const C = D.cp, M = JSON.parse(JSON.stringify(P_.maintenance || { on: false, type: 'pct', pct: 5, amt: 0, due: '' })), cur = currencyWord(P_.currency, getLang());
  const msave = mut => { mut(M); const r = saveMaintenance(user, M); if (r.err) { setTimeout(redraw, 0); return r; } return { msg: D.saved }; };
  return h('div.cpage', {}, pageHead(C.maint, C.maintHint, toggle(M.on, on => { msave(c => c.on = on); redraw(); }, C.maintOn)),
    M.on ? h('div.plbody', {}, h('div.fpair', {}, fld(C.val, selIn(M.type, [['pct', C.byPct], ['amt', C.byAmt]], v => { const r = msave(c => { c.type = v; if (v === 'pct') c.pct ||= 5; else c.amt ||= 10000; }); redraw(); return r; })),
        fld(M.type === 'pct' ? '%' : cur, numIn(M.type === 'pct' ? M.pct : M.amt, v => msave(c => c[M.type] = v), { w: '10rem' }))),
      fld(C.due, txtIn(M.due || '', v => msave(c => c.due = v.trim()), { w: '20rem', ph: C.duePh }))) : null);
}
