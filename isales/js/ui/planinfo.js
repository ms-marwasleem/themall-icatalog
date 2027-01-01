import { t } from '../i18n.js';
import { data, state } from '../store.js';
import { quote, customQuote } from '../core/pricing.js';
import { getLang } from '../i18n.js';
import { planName } from '../core/plan.js';
import { locName } from '../data/db.js';
/** Name of the unit's location (front / back / ... as set by the admin), in the current language. */
export const locLabel = u => locName(u, getLang());

export const planOf = id => data.project.plans.find(p => p.id === id);
export { FREQ } from '../core/planrows.js';
/** Describe one picked payment plan (registered or custom) for a unit. */
export function entryInfo(unit, e) {
  const T = t(), P = data.project;
  if (e.id === 'custom') {
    const q = customQuote(unit, e.cp, P.customPlan, P.frequencies);
    return { id: 'custom', q, name: T.customTitle, sub: q.cash ? T.customCash : `${T.years(e.cp.years)} · ${T.downPct(q.downPct)}`, freq: e.cp.freq,
      extraText: q.extraCount ? `${T.extraEvery[e.cp.extra.kind]}: ${T.nPay(q.extraCount)}` : null };
  }
  const p = planOf(e.id), q = quote(unit, p, P.frequencies);
  return p.kind === 'cash' ? { id: p.id, q, name: planName(p, getLang()) || T.cash, sub: T.downPct(100), freq: null }
    : { id: p.id, q, name: planName(p, getLang()) || T.years(p.years), sub: T.downPct(p.down), freq: p.freq };
}
export const defaultPickId = () => (data.project.plans.find(p => p.id === data.project.defaultPlanId) || data.project.plans.find(p => p.kind !== 'cash') || data.project.plans[0]).id;
/** Picked plans in the order they are displayed (registered plans in dashboard order, custom last), never in click order. */
export const orderedPicks = list => { const idx = e => e.id === 'custom' ? 1e6 : data.project.plans.findIndex(p => p.id === e.id); return [...list].sort((a, b) => idx(a) - idx(b)); };
