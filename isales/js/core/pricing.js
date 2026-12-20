// Pure business logic. No DOM, no network.
export const listPrice = u => u.area * u.ppm2;
const sortedKeys = o => Object.keys(o).map(Number).sort((a, b) => a - b);
/** Linear interpolation of the admin's years->factor table (so a years slider works between the table points). */
export function yearsFactor(table, y) {
  const k = sortedKeys(table); if (y <= k[0]) return table[k[0]]; if (y >= k[k.length - 1]) return table[k[k.length - 1]];
  for (let i = 1; i < k.length; i++) if (y <= k[i]) return table[k[i - 1]] + (table[k[i]] - table[k[i - 1]]) * (y - k[i - 1]) / (k[i] - k[i - 1]);
}
/** Registered plan quote. Down payment and frequency are fixed by the plan. */
export function quote(unit, plan, frequencies) {
  const total = Math.round(listPrice(unit) * plan.priceFactor);
  if (plan.kind === 'cash') return { total, down: total, installment: 0, count: 0, downPct: 100 };
  const down = Math.round(total * plan.down / 100), count = plan.years * frequencies[plan.freq];
  // Named extra payments set in the dashboard (one-time or recurring every X); they come out of the installments.
  const payments = (plan.payments || []).map(x => ({ name: x.name, mode: x.mode, every: x.every, count: x.mode === 'every' ? x.count : 1, each: Math.round(total * x.pct / 100) }));
  const payTotal = payments.reduce((s, x) => s + x.each * x.count, 0);
  return { total, down, installment: Math.round((total - down - payTotal) / count), count, downPct: plan.down, freq: plan.freq, payments, payTotal };
}
export const customYears = cfg => cfg.years.mode === 'list' ? cfg.years.list : null;
/** Total price of a custom plan: list price x years factor x frequency factor x extra-payment factor (all set by the admin). */
export function customTotal(unit, cp, cfg) {
  const f = yearsFactor(cfg.yearsFactor, cp.years) * (cfg.freqFactor[cp.freq] ?? 1) * (cp.extra ? cfg.extras.factor[cp.extra.kind] ?? 1 : 1);
  return Math.round(listPrice(unit) * f);
}
export function customQuote(unit, cp, cfg, frequencies) {
  const total = customTotal(unit, cp, cfg);
  let down = cp.downMode === 'amt' ? Math.min(total, Math.max(0, Math.round(cp.downAmt || 0))) : Math.round(total * cp.downPct / 100);
  const downPct = Math.round(down / total * 1000) / 10;
  if (down >= total) return { total, down: total, installment: 0, count: 0, downPct: 100, cash: true, extraCount: 0, extraAmt: 0, extraTotal: 0, freq: cp.freq };
  const ex = cp.extra, extraCount = ex ? cp.years * cfg.extras.perYear[ex.kind] : 0;
  let extraAmt = ex ? (ex.mode === 'amt' ? Math.round(ex.amt || 0) : Math.round(total * ex.pct / 100)) : 0;
  extraAmt = Math.min(extraAmt, Math.floor(Math.max(0, total - down) / Math.max(1, extraCount)));
  const extraTotal = extraCount * extraAmt, count = cp.years * frequencies[cp.freq];
  return { total, down, downPct, installment: Math.max(0, Math.round((total - down - extraTotal) / count)), count, extraCount, extraAmt, extraTotal, freq: cp.freq };
}
/** Max allowed value of ONE extra payment (EGP) given the admin limits. */
export function maxExtraAmt(unit, cp, cfg) {
  const total = customTotal(unit, cp, cfg), n = cp.years * cfg.extras.perYear[cp.extra.kind];
  return Math.floor(Math.min(total * cfg.extras.maxPctEach / 100, total * cfg.extras.maxTotalPct / 100 / n));
}
export const defaultCustom = cfg => ({ years: cfg.years.mode === 'list' ? (cfg.years.list[1] ?? cfg.years.list[0]) : Math.round((cfg.years.min + cfg.years.max) / 2), downMode: 'pct', downPct: cfg.down.def, downAmt: 0, freq: cfg.frequencies[0], extra: null });
