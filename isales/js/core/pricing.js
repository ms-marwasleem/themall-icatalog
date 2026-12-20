// Business logic. Prices come ONLY from the dashboard's price-per-m² grid (floor x location x plan) minus the approved discount.
import { db, ppmFor, listPriceOf, discountPct } from '../data/db.js';
import { payCount } from './plan.js';
/** "List price" of a unit = area x price/m² of the default plan (before any approved discount). */
export const listPrice = listPriceOf;
export { discountPct };
/** Registered plan quote. Down payment and frequency are fixed by the plan. null = no price set for this unit under this plan. */
export function quote(unit, plan, frequencies) {
  const ppm = ppmFor(unit, plan.id); if (!(ppm > 0)) return null;
  const disc = discountPct(unit.code), before = Math.round(unit.area * ppm), total = Math.round(unit.area * ppm * (1 - disc / 100));
  const maint = maintOf(total, db.project.maintenance);
  if (plan.kind === 'cash') return { total, before, disc, down: total, installment: 0, count: 0, downPct: 100, cash: true, maint };
  const down = Math.round(total * plan.down / 100), count = plan.freq === 'none' ? 0 : plan.years * frequencies[plan.freq];
  // Named extra payments set in the dashboard: a % of the price or a fixed amount; recurring ones repeat over the plan duration.
  const payments = (plan.payments || []).map(x => ({ name: x.name, due: x.due || '', mode: x.mode, every: x.every, count: payCount(x, plan), each: x.type === 'amt' ? Math.round(x.amt) : Math.round(total * x.pct / 100) }));
  const payTotal = payments.reduce((s, x) => s + x.each * x.count, 0), rest = Math.max(0, total - down - payTotal);
  return { total, before, disc, down, installment: count ? Math.round(rest / count) : 0, count, downPct: plan.down, freq: plan.freq, payments, payTotal, rest, maint };
}
/* ---- custom plan: price rules set by the admin ----
   years: one % per extra year (1 year = list price, 2 years = +1x%, 3 years = +2x% ...). Down payment: every +perPct % above the default lowers the price by dropPct %
   (and every -perPct % below it raises it). Installment system and extra payments never change the price. */
export const yearsFactor = (cfg, y) => 1 + cfg.yearPct / 100 * (Math.max(1, y) - 1);
export const downFactor = (cfg, pct) => Math.max(.1, 1 - (pct - cfg.down.def) / cfg.downDrop.perPct * cfg.downDrop.dropPct / 100);
/** Price, down payment and down % of a custom plan (the down-payment price drop makes "down as amount" circular, so it is solved by iteration). */
export function customBase(unit, cp, cfg) {
  const base = listPrice(unit) * yearsFactor(cfg, cp.years) * (1 - discountPct(unit.code) / 100);
  if (cp.downMode !== 'amt') { const p = Math.max(cfg.down.min, Math.min(cfg.down.max, cp.downPct)), total = Math.round(base * downFactor(cfg, p)); return { total, down: Math.round(total * p / 100), downPct: p }; }
  const amt = Math.max(0, Math.round(cp.downAmt || 0)); let p = Math.min(100, amt / base * 100), total = base;
  for (let i = 0; i < 12; i++) { total = base * downFactor(cfg, p); p = Math.min(100, amt / total * 100); }
  total = Math.round(base * downFactor(cfg, p)); return { total, down: Math.min(total, amt), downPct: Math.round(Math.min(total, amt) / total * 1000) / 10 };
}
export const customTotal = (unit, cp, cfg) => customBase(unit, cp, cfg).total;
/** Maintenance payment (when the admin enabled it): part of every plan (registered + custom), paid on top of the price. */
export const maintOf = (total, m) => { return m?.on ? { amt: m.type === 'amt' ? Math.round(m.amt) : Math.round(total * m.pct / 100), due: m.due || '', pct: m.type === 'pct' ? m.pct : null } : null; };
export function customQuote(unit, cp, cfg, frequencies) {
  const { total, down, downPct } = customBase(unit, cp, cfg), maint = maintOf(total, db.project.maintenance);
  if (down >= total) return { total, down: total, installment: 0, count: 0, downPct: 100, cash: true, extraCount: 0, extraAmt: 0, extraTotal: 0, freq: cp.freq, maint };
  const ex = cp.extra, extraCount = ex ? cp.years * cfg.extras.perYear[ex.kind] : 0;
  let extraAmt = ex ? (ex.mode === 'amt' ? Math.round(ex.amt || 0) : Math.round(total * ex.pct / 100)) : 0;
  extraAmt = Math.min(extraAmt, Math.floor(Math.max(0, total - down) / Math.max(1, extraCount)));
  const extraTotal = extraCount * extraAmt, count = cp.years * frequencies[cp.freq];
  return { total, down, downPct, installment: Math.max(0, Math.round((total - down - extraTotal) / count)), count, extraCount, extraAmt, extraTotal, freq: cp.freq, maint };
}
/** Max allowed value of ONE extra payment (EGP) given the admin limits. */
export function maxExtraAmt(unit, cp, cfg) {
  const total = customTotal(unit, cp, cfg), n = cp.years * cfg.extras.perYear[cp.extra.kind];
  return Math.floor(Math.min(total * cfg.extras.maxPctEach / 100, total * cfg.extras.maxTotalPct / 100 / n));
}
export const defaultCustom = cfg => ({ years: Math.round((cfg.years.min + cfg.years.max) / 2), downMode: 'pct', downPct: cfg.down.def, downAmt: 0, freq: cfg.frequencies[0], extra: null });
