// Pure business logic. No DOM, no network.
export const listPrice = u => u.area * u.ppm2;
export function quote(unit, plan, { downPct, freq = 'monthly' } = {}, frequencies = { monthly: 12 }) {
  const total = Math.round(listPrice(unit) * plan.priceFactor);
  if (plan.kind === 'cash') return { total, down: total, installment: 0, count: 0, downPct: 100 };
  const dp = downPct ?? plan.down, down = Math.round(total * dp / 100);
  const count = plan.years * frequencies[freq];
  return { total, down, installment: Math.round((total - down) / count), count, downPct: dp };
}

/** Custom plan quote: rules (years, factor, extras) come from the dashboard config `cfg`. */
export function customQuote(unit, cp, cfg, frequencies) {
  const total = Math.round(listPrice(unit) * (cfg.priceFactor[cp.years] ?? 1));
  const down = Math.round(total * cp.downPct / 100);
  const ex = cp.extra, exCount = ex ? cp.years * cfg.extras.perYear[ex.kind] : 0, exAmt = ex ? Math.round(total * ex.pct / 100) : 0, exTotal = exCount * exAmt;
  const count = cp.years * frequencies[cp.freq];
  return { total, down, installment: Math.max(0, Math.round((total - down - exTotal) / count)), count, downPct: cp.downPct, extraAmt: exAmt, extraCount: exCount, extraTotal: exTotal };
}
/** Largest allowed % per extra payment so that all extras together stay within the admin limit. */
export const maxExtraPct = (cfg, years, kind) => Math.floor(cfg.extras.maxTotalPct / (years * cfg.extras.perYear[kind]) * 2) / 2;
export const defaultCustom = cfg => ({ years: cfg.years[1] ?? cfg.years[0], downPct: cfg.down.def, freq: cfg.frequencies[0], extra: null });
