import { h } from '../dom.js';
import { db, saveCustomPlan, isAdmin } from '../../data/db.js';
import { dt } from './dt.js';
import { fld, numIn, txtIn, selIn, done } from './fields.js';

const FREQ = ['monthly', 'quarterly', 'yearly'], KINDS = ['yearly', 'semi', 'quarterly'];
/** Pricing rules for the client's custom plan. Admin only. Years = slider (min..max); ONE % per extra year; down payment range + price drop; installment systems and extra payments never change the price; maintenance payment. */
export function customPage({ user, redraw }) {
  const D = dt(), C = D.cp, P = D.pl;
  if (!isAdmin(user)) return h('div.empty', {}, D.errors.denied);
  const cfg = JSON.parse(JSON.stringify(db.project.customPlan)), M = cfg.maintenance, cur = db.project.currency[document.documentElement.lang === 'en' ? 'en' : 'ar'];
  const save = mut => { mut(cfg); const r = saveCustomPlan(user, cfg); if (r.err) { setTimeout(redraw, 0); return r; } return { msg: D.saved }; };
  const checks = (all, on, label, set) => h('div.chips', {}, all.map(k => h('button.pill.sm' + (on.includes(k) ? '.on' : ''), { onclick: () => { const r = save(c => set(c, on.includes(k) ? on.filter(x => x !== k) : [...on, k])); done(r); redraw(); } }, label(k))));
  const kindLbl = k => ({ yearly: P.freqs.yearly, semi: P.freqs.semi, quarterly: P.freqs.quarterly })[k];
  const ex = []; for (let y = cfg.years.min; y <= Math.min(cfg.years.max, cfg.years.min + 9); y++) ex.push(y === 1 ? C.year1 : C.yearEx(y, Math.round(cfg.yearPct * (y - 1) * 100) / 100));
  return h('div.cpage', {}, h('div.sub', {}, C.intro),
    h('div.card2', {}, h('h4', {}, C.yearsT), h('div.sub.dim', {}, C.yearsHint),
      h('div.plbody', {}, fld(C.yearsMin, numIn(cfg.years.min, v => save(c => c.years.min = Math.round(v)), { w: '8rem' })), fld(C.yearsMax, numIn(cfg.years.max, v => save(c => c.years.max = Math.round(v)), { w: '8rem' })))),
    h('div.card2', {}, h('h4', {}, C.yearT), h('div.plbody', {}, fld(C.yearPct, numIn(cfg.yearPct, v => save(c => c.yearPct = v), { suffix: '%' }))), h('div.sub.dim', {}, C.yearHint), h('div.sub.dim', {}, ex.join('  ·  '))),
    h('div.card2', {}, h('h4', {}, C.down), h('div.plbody', {}, fld(C.min, numIn(cfg.down.min, v => save(c => c.down.min = v), { suffix: '%' })), fld(C.max, numIn(cfg.down.max, v => save(c => c.down.max = v), { suffix: '%' })), fld(C.def, numIn(cfg.down.def, v => save(c => c.down.def = v), { suffix: '%' }))),
      h('h4', {}, C.downDropT), h('div.plbody', {}, fld(C.downDropA, numIn(cfg.downDrop.perPct, v => save(c => c.downDrop.perPct = v), { suffix: '%' })), fld(C.downDropB, numIn(cfg.downDrop.dropPct, v => save(c => c.downDrop.dropPct = v), { suffix: '%' }))), h('div.sub.dim', {}, C.downDropHint)),
    h('div.card2', {}, h('h4', {}, C.freq), h('div.sub.dim', {}, C.freqHint), checks(FREQ, cfg.frequencies, f => P.freqs[f], (c, v) => { c.frequencies = v; })),
    h('div.card2', {}, h('h4', {}, C.extras), h('div.sub.dim', {}, C.extrasHint), h('div.sub', {}, C.kinds), checks(KINDS, cfg.extras.kinds, kindLbl, (c, v) => { c.extras.kinds = v; }),
      h('div.plbody', {}, fld(C.maxEach, numIn(cfg.extras.maxPctEach, v => save(c => c.extras.maxPctEach = v), { suffix: '%' })), fld(C.maxTotal, numIn(cfg.extras.maxTotalPct, v => save(c => c.extras.maxTotalPct = v), { suffix: '%' })))),
    h('div.card2', {}, h('h4', {}, C.maint), h('div.sub.dim', {}, C.maintHint),
      h('div.plbody', {}, fld(C.maintOn, selIn(M.on ? '1' : '0', [['1', C.on], ['0', C.off]], v => { const r = save(c => c.maintenance.on = v === '1'); redraw(); return r; })),
        M.on ? [fld(C.val, selIn(M.type, [['pct', C.byPct], ['amt', C.byAmt]], v => { const r = save(c => { c.maintenance.type = v; if (v === 'pct') c.maintenance.pct ||= 5; else c.maintenance.amt ||= 10000; }); redraw(); return r; })),
          fld(M.type === 'pct' ? '%' : cur, numIn(M.type === 'pct' ? M.pct : M.amt, v => save(c => c.maintenance[M.type] = v), { w: '10rem' })),
          fld(C.due, txtIn(M.due || '', v => save(c => c.maintenance.due = v.trim()), { w: '20rem', ph: C.duePh }))] : null)));
}
