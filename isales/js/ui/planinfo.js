import { t } from '../i18n.js';
import { data } from '../store.js';
import { quote, customQuote } from '../core/pricing.js';

export const planOf = id => data.project.plans.find(p => p.id === id);
/** Describe one chosen payment plan (registered or custom) for a unit. */
export function entryInfo(unit, e) {
  const T = t(), P = data.project;
  if (e.id === 'custom') {
    const q = customQuote(unit, e.cp, P.customPlan, P.frequencies);
    return { q, name: T.customShort, sub: `${T.years(e.cp.years)} · ${T.downPct(q.downPct)}`, freq: e.cp.freq, extraText: e.cp.extra ? T.extraN(q.extraCount, T.extraKind[e.cp.extra.kind], q.extraAmt) : null, custom: true };
  }
  const p = planOf(e.id), q = quote(unit, p, { downPct: e.downPct ?? p.down, freq: e.freq || 'monthly' }, P.frequencies);
  return p.kind === 'cash' ? { q, name: T.cash, sub: T.discount(p.discountPct), freq: null }
    : { q, name: T.years(p.years), sub: T.downPct(q.downPct), freq: e.freq || 'monthly' };
}
