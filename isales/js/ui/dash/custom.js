import { h } from '../dom.js';
import { db, saveCustomPlan, isAdmin } from '../../data/db.js';
import { dt } from './dt.js';
import { fld, numIn, selIn, done } from './fields.js';
import { toast } from '../dialog.js';

const FREQ = ['monthly', 'quarterly', 'semi'], KINDS = ['yearly', 'semi', 'quarterly'];
const pct = f => Math.round((f - 1) * 10000) / 100, fac = p => Math.round((1 + p / 100) * 10000) / 10000;
/** Pricing parameters for the client's custom plan (what the client may choose, and how each choice moves the price). Admin only. */
export function customPage({ user, redraw }) {
  const D = dt(), C = D.cp, P = D.pl;
  if (!isAdmin(user)) return h('div.empty', {}, D.errors.denied);
  const cfg = JSON.parse(JSON.stringify(db.project.customPlan));
  const save = mut => { mut(cfg); const r = saveCustomPlan(user, cfg); if (r.err) { setTimeout(redraw, 0); return r; } return { msg: D.saved }; };
  const checks = (all, on, label, set) => h('div.chips', {}, all.map(k => h('button.pill.sm' + (on.includes(k) ? '.on' : ''), { onclick: () => { const r = save(c => set(c, on.includes(k) ? on.filter(x => x !== k) : [...on, k])); done(r); redraw(); } }, label(k))));
  const lang = document.documentElement.lang === 'en';
  const kindLbl = k => ({ yearly: lang ? 'Yearly' : 'سنوية', semi: lang ? 'Semi-annual' : 'نصف سنوية', quarterly: lang ? 'Quarterly' : 'ربع سنوية' })[k];
  const years = Object.keys(cfg.yearsFactor).map(Number).sort((a, b) => a - b);
  const yRows = years.map(y => h('div.payrow', {}, h('b.num', {}, `${y} ${C.year}`), numIn(pct(cfg.yearsFactor[y]), v => save(c => c.yearsFactor[y] = fac(v)), { w: '8rem', suffix: '%' }),
    years.length > 1 ? h('button.pill.sm.danger', { onclick: () => { done(save(c => delete c.yearsFactor[y])); redraw(); } }, '✕') : null));
  const addYear = h('div.payrow', {}, numIn('', v => { if (!(v >= 1 && v <= 40)) return { err: 'numBad' }; const r = save(c => c.yearsFactor[Math.round(v)] ??= 1); redraw(); return r; }, { w: '7rem', suffix: C.year }), h('span.sub', {}, C.addYear));
  return h('div.cpage', {}, h('div.sub', {}, C.intro),
    h('div.card2', {}, h('h4', {}, C.years), fld(C.mode, selIn(cfg.years.mode, [['list', C.list], ['range', C.range]], v => { const r = save(c => { c.years.mode = v; if (v === 'range') { c.years.min ??= years[0]; c.years.max ??= years[years.length - 1]; } }); redraw(); return r; })),
      cfg.years.mode === 'range' ? h('div.plbody', {}, fld(C.min, numIn(cfg.years.min, v => save(c => c.years.min = v))), fld(C.max, numIn(cfg.years.max, v => save(c => c.years.max = v)))) : null,
      h('div.sub', {}, C.yearsTable), h('div.sub.dim', {}, C.yearsTableHint), yRows, addYear),
    h('div.card2', {}, h('h4', {}, C.freq), checks(FREQ, cfg.frequencies, f => P.freqs[f], (c, v) => { c.frequencies = v; }),
      h('div.plbody', {}, FREQ.filter(f => cfg.frequencies.includes(f)).map(f => fld(P.freqs[f], numIn(pct(cfg.freqFactor[f] ?? 1), v => save(c => c.freqFactor[f] = fac(v)), { suffix: '%' }))))),
    h('div.card2', {}, h('h4', {}, C.down), h('div.plbody', {}, fld(C.min, numIn(cfg.down.min, v => save(c => c.down.min = v), { suffix: '%' })), fld(C.max, numIn(cfg.down.max, v => save(c => c.down.max = v), { suffix: '%' })), fld(C.def, numIn(cfg.down.def, v => save(c => c.down.def = v), { suffix: '%' })))),
    h('div.card2', {}, h('h4', {}, C.extras), h('div.sub', {}, C.kinds), checks(KINDS, cfg.extras.kinds, kindLbl, (c, v) => { c.extras.kinds = v; }),
      h('div.plbody', {}, KINDS.filter(k => cfg.extras.kinds.includes(k)).map(k => fld(`${C.kindEff}: ${kindLbl(k)}`, numIn(pct(cfg.extras.factor[k] ?? 1), v => save(c => c.extras.factor[k] = fac(v)), { suffix: '%' })))),
      h('div.plbody', {}, fld(C.maxEach, numIn(cfg.extras.maxPctEach, v => save(c => c.extras.maxPctEach = v), { suffix: '%' })), fld(C.maxTotal, numIn(cfg.extras.maxTotalPct, v => save(c => c.extras.maxTotalPct = v), { suffix: '%' })))));
}
