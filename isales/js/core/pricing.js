// Pure business logic. No DOM, no network.
export const listPrice = u => u.area * u.ppm2;
export function quote(unit, plan, { downPct, freq = 'monthly' } = {}, frequencies = { monthly: 12 }) {
  const total = Math.round(listPrice(unit) * plan.priceFactor);
  if (plan.kind === 'cash') return { total, down: total, installment: 0, count: 0, downPct: 100 };
  const dp = downPct ?? plan.down, down = Math.round(total * dp / 100);
  const count = plan.years * frequencies[freq];
  return { total, down, installment: Math.round((total - down) / count), count, downPct: dp };
}
