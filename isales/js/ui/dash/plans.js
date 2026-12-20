import { h } from '../dom.js';
import { db, savePlan, deletePlan, movePlan, setDefaultPlan, isAdmin, can, planPayTotalPct } from '../../data/db.js';
import { dt, errMsg } from './dt.js';
import { fld, numIn, txtIn, selIn, done } from './fields.js';
import { formDlg, ask, toast } from '../dialog.js';

const FREQ = ['monthly', 'quarterly', 'semi'];
/** Registered payment plans: add / edit / delete / reorder / default. Installment plans can carry named payments (one-time or recurring). No interest. */
export function plansPage({ user, redraw }) {
  const D = dt(), P = D.pl, admin = isAdmin(user), P_ = db.project;
  if (!can(user, 'plans')) return h('div.empty', {}, D.errors.denied);
  const save = (plan, mut) => { const c = JSON.parse(JSON.stringify(plan)); mut(c); const r = savePlan(user, c); if (r.err) { setTimeout(redraw, 0); return r; } return { msg: D.saved }; };
  const title = p => p.kind === 'cash' ? P.cash : P.yearsN(p.years);
  const payRow = (p, x, i) => h('div.payrow', {}, txtIn(x.name, v => save(p, c => c.payments[i].name = v), { w: '14rem', ph: P.payName }),
    selIn(x.mode, [['once', P.once], ['every', P.every]], v => { const r = save(p, c => { c.payments[i].mode = v; if (v === 'every') { c.payments[i].every ||= 'yearly'; c.payments[i].count ||= 2; } }); redraw(); return r; }),
    numIn(x.pct, v => save(p, c => c.payments[i].pct = v), { w: '7rem', suffix: P.payPct }),
    x.mode === 'every' ? [selIn(x.every || 'yearly', [['monthly', P.freqs.monthly], ['quarterly', P.freqs.quarterly], ['semi', P.freqs.semi], ['yearly', P.freqs.yearly]], v => save(p, c => c.payments[i].every = v)),
      numIn(x.count, v => save(p, c => c.payments[i].count = Math.round(v)), { w: '6rem', suffix: P.times })] : null,
    h('button.pill.sm.danger', { onclick: () => { const r = save(p, c => c.payments.splice(i, 1)); done(r); redraw(); } }, '✕'));
  const card = (p, i, list) => {
    const isDef = db.project.defaultPlanId === p.id, restPct = p.kind === 'cash' ? 0 : Math.round((100 - p.down - planPayTotalPct(p)) * 100) / 100;
    return h('div.plcard' + (isDef ? '.on' : ''), {},
      h('div.plh', {}, h('b', {}, title(p)), h('span.sub', {}, p.kind === 'cash' ? P.cash : P.inst), isDef ? h('span.pill.on.sm', {}, P.def + ' ✓') : null, h('span.grow'),
        h('button.pill.sm', { disabled: i === 0, onclick: () => { movePlan(user, p.id, -1); } }, '▲'), h('button.pill.sm', { disabled: i === list.length - 1, onclick: () => { movePlan(user, p.id, 1); } }, '▼'),
        admin && !isDef ? h('button.pill.sm', { onclick: () => { setDefaultPlan(user, p.id); toast(D.saved); } }, P.makeDef) : null,
        h('button.pill.sm.danger', { onclick: async () => { if (!await ask(P.delTitle, P.delMsg, D.delete)) return; const r = deletePlan(user, p.id); r.err ? toast(errMsg(r.err), true) : toast(D.saved); } }, D.delete)),
      p.kind === 'cash' ? h('div.plbody', {}, fld(P.discount, numIn(p.discountPct, v => save(p, c => c.discountPct = v), { suffix: '%' })))
        : h('div.plbody', {}, fld(P.years, numIn(p.years, v => save(p, c => c.years = Math.round(v)))), fld(P.down, numIn(p.down, v => save(p, c => c.down = v), { suffix: '%' })),
          fld(P.freq, selIn(p.freq, FREQ.map(f => [f, P.freqs[f]]), v => save(p, c => c.freq = v))),
          fld(P.markup, numIn(Math.round((p.priceFactor - 1) * 10000) / 100, v => save(p, c => c.priceFactor = Math.round((1 + v / 100) * 10000) / 10000), { suffix: '%' }))),
      p.kind === 'cash' ? null : h('div.pays', {}, h('div.sub', {}, `${P.payments} · ${P.restPct(restPct)}`),
        (p.payments || []).length ? p.payments.map((x, k) => payRow(p, x, k)) : h('div.sub.dim', {}, P.noPay),
        h('button.pill.sm', { onclick: () => { const r = save(p, c => { (c.payments ||= []).push({ id: 'x' + Date.now().toString(36), name: P.payName, mode: 'once', pct: 5 }); }); r.err ? toast(errMsg(r.err), true) : redraw(); } }, '+ ' + P.addPay)));
  };
  const addBtn = h('button.btn.primary.sm', { onclick: () => formDlg(P.newTitle, [
    { key: 'kind', label: P.type, type: 'select', value: 'installment', options: [{ value: 'installment', label: P.inst }, { value: 'cash', label: P.cash }] },
    { key: 'years', label: P.years, type: 'number', value: 5 }, { key: 'down', label: P.down + ' / ' + P.discount, type: 'number', value: 20 },
    { key: 'freq', label: P.freq, type: 'select', value: 'monthly', options: FREQ.map(f => ({ value: f, label: P.freqs[f] })) }, { key: 'markup', label: P.markup, type: 'number', value: 0 }
  ], v => { const plan = v.kind === 'cash' ? { kind: 'cash', years: 0, discountPct: v.down, priceFactor: 1 } : { kind: 'installment', years: Math.round(v.years), down: v.down, freq: v.freq, priceFactor: 1 + (v.markup || 0) / 100, payments: [] };
    const r = savePlan(user, plan); if (r.err) return errMsg(r.err); toast(D.saved); }, { okLabel: D.add }) }, '+ ' + P.add);
  return h('div.plans', {}, h('div.dt-bar', {}, h('span.sub', {}, P.hint), addBtn), ...P_.plans.map(card));
}
