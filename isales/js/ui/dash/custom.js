import { onTabReset } from './dashnav.js';
import { h } from '../dom.js';
import { tipHead } from './layout.js';
import { db, saveCustomPlan, isAdmin } from '../../data/db.js';
import { dt } from './dt.js';
import { fld, numIn, txtIn, selIn, done } from './fields.js';

let exYears = 0;
onTabReset(() => { exYears = 0; });
const FREQ = ['monthly', 'quarterly', 'semi', 'yearly'], KINDS = ['yearly', 'semi', 'quarterly'];
/** Pricing rules for the client's custom plan. Admin only. Years = slider (min..max); ONE % per extra year; down payment range + price drop; installment systems and extra payments never change the price; (maintenance payment moved to the Plans tab: it applies to all plans). */
export function customPage({ user, redraw }) {
  const D = dt(), C = D.cp, P = D.pl;
  if (!isAdmin(user)) return h('div.empty', {}, D.errors.denied);
  const cfg = JSON.parse(JSON.stringify(db.project.customPlan));
  const save = mut => { mut(cfg); const r = saveCustomPlan(user, cfg); if (r.err) { setTimeout(redraw, 0); return r; } return { msg: D.saved }; };
  const checks = (all, on, label, set) => h('div.chips', {}, all.map(k => h('button.pill.sm' + (on.includes(k) ? '.on' : ''), { onclick: () => { const r = save(c => set(c, on.includes(k) ? on.filter(x => x !== k) : [...on, k])); done(r); redraw(); } }, label(k))));
  const kindLbl = k => ({ yearly: P.freqs.yearly, semi: P.freqs.semi, quarterly: P.freqs.quarterly })[k];
  // ONE example, for the number of years picked here (not a list of every year)
  const yrs = []; for (let y = cfg.years.min; y <= cfg.years.max && yrs.length < 40; y++) yrs.push(y);
  if (!yrs.includes(exYears)) exYears = yrs.includes(5) ? 5 : yrs[0];
  const exLine = exYears === 1 ? C.year1 : C.yearEx(exYears, Math.round(cfg.yearPct * (exYears - 1) * 100) / 100);
  const exPick = h('div.plbody', {}, fld(C.exFor, h('select.dsel.sm', { onchange: e => { exYears = +e.target.value; redraw(); } }, yrs.map(y => h('option', { value: y, selected: y === exYears }, String(y))))), h('div.sub.dim', {}, exLine));
  return h('div.cpage', {}, h('h4.sech', {}, C.title), h('p.sub.dim', {}, C.intro),
    h('div.card2', {}, tipHead('h4', C.yearsT, C.yearsHint),
      h('div.plbody', {}, fld(C.yearsMin, numIn(cfg.years.min, v => save(c => c.years.min = Math.round(v)), { w: '8rem' })), fld(C.yearsMax, numIn(cfg.years.max, v => save(c => c.years.max = Math.round(v)), { w: '8rem' }))),
      tipHead('h4', C.yearT, C.yearHint), h('div.plbody', {}, fld(C.yearPct, numIn(cfg.yearPct, v => save(c => c.yearPct = v), { suffix: '%' }))), exPick),
    h('div.card2', {}, tipHead('h4', C.down, C.downIntro), h('div.plbody', {}, fld(C.downMin, numIn(cfg.down.min, v => save(c => c.down.min = v), { suffix: '%' })), fld(C.downMax, numIn(cfg.down.max, v => save(c => c.down.max = v), { suffix: '%' })), fld(C.def, numIn(cfg.down.def, v => save(c => c.down.def = v), { suffix: '%' }))),
      tipHead('h4', C.downDropT, C.downDropHint), h('div.plbody', {}, fld(C.downDropA, numIn(cfg.downDrop.perPct, v => save(c => c.downDrop.perPct = v), { suffix: '%' })), fld(C.downDropB, numIn(cfg.downDrop.dropPct, v => save(c => c.downDrop.dropPct = v), { suffix: '%' })))),
    h('div.card2', {}, tipHead('h4', C.freq, C.freqHint), checks(FREQ, cfg.frequencies, f => P.freqs[f], (c, v) => { c.frequencies = v; })),
    h('div.card2', {}, tipHead('h4', C.extras, C.extrasHint), checks(KINDS, cfg.extras.kinds, kindLbl, (c, v) => { c.extras.kinds = v; }))
)
}
