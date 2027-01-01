// Price maths for the client web page: the same rules as core/pricing.js + ui/planinfo.js, but pure (all data is passed in), so it
// can run on the page of a client who has no iSALES account. Prices are always recomputed from the CURRENT dashboard data.
import { payCount, planName } from '../core/plan.js';
import { t, getLang } from '../i18n.js';

/** Fingerprint of a payment plan's terms (used to tell the client "payment plans were updated"). */
export const planSig = p => JSON.stringify([...(p.name ? [p.name] : []), p.kind, p.years || 0, p.down || 0, p.freq || '', (p.payments || []).map(x => [x.name, x.type, x.pct, x.amt, x.mode, x.every, x.due])]);

/** P = project (plans, ppm, maintenance, frequencies, customPlan, defaultPlanId). */
export function makeCalc(P) {
  const ppmFor = (u, id) => +P.ppm?.[`${u.floor}|${u.loc}|${id}`] || 0;
  const basePlanId = u => ppmFor(u, P.defaultPlanId) ? P.defaultPlanId : (P.plans.find(p => ppmFor(u, p.id)) || {}).id;
  const listPrice = u => { const id = basePlanId(u); return id ? Math.round(u.area * ppmFor(u, id)) : 0; };
  const maintOf = total => { const m = P.maintenance; return m?.on ? { amt: m.type === 'amt' ? Math.round(m.amt) : Math.round(total * m.pct / 100), due: m.due || '', pct: m.type === 'pct' ? m.pct : null } : null; };
  const FQ = P.frequencies;

  function quote(unit, plan, disc) {
    const ppm = ppmFor(unit, plan.id); if (!(ppm > 0)) return null;
    const before = Math.round(unit.area * ppm), total = Math.round(unit.area * ppm * (1 - disc / 100)), maint = maintOf(total);
    if (plan.kind === 'cash') return { total, before, disc, down: total, installment: 0, count: 0, downPct: 100, cash: true, maint };
    const down = Math.round(total * plan.down / 100), count = plan.freq === 'none' ? 0 : plan.years * FQ[plan.freq];
    const payments = (plan.payments || []).map(x => ({ name: x.name, due: x.due || '', mode: x.mode, every: x.every, count: payCount(x, plan), each: x.type === 'amt' ? Math.round(x.amt) : Math.round(total * x.pct / 100) }));
    const payTotal = payments.reduce((s, x) => s + x.each * x.count, 0), rest = Math.max(0, total - down - payTotal);
    return { total, before, disc, down, installment: count ? Math.round(rest / count) : 0, count, downPct: plan.down, freq: plan.freq, payments, payTotal, rest, maint };
  }

  const C = P.customPlan;
  const yearsFactor = y => 1 + C.yearPct / 100 * (Math.max(1, y) - 1);
  const downFactor = pct => Math.max(.1, 1 - (pct - C.down.def) / C.downDrop.perPct * C.downDrop.dropPct / 100);
  function customBase(unit, cp, disc) {
    const base = listPrice(unit) * yearsFactor(cp.years) * (1 - disc / 100);
    if (cp.downMode !== 'amt') { const p = Math.max(C.down.min, Math.min(C.down.max, cp.downPct)), total = Math.round(base * downFactor(p)); return { total, down: Math.round(total * p / 100), downPct: p }; }
    const amt = Math.max(0, Math.round(cp.downAmt || 0)); let p = Math.min(100, amt / base * 100), total = base;
    for (let i = 0; i < 12; i++) { total = base * downFactor(p); p = Math.min(100, amt / total * 100); }
    total = Math.round(base * downFactor(p)); return { total, down: Math.min(total, amt), downPct: Math.round(Math.min(total, amt) / total * 1000) / 10 };
  }
  function customQuote(unit, cp, disc) {
    const { total, down, downPct } = customBase(unit, cp, disc), maint = maintOf(total);
    if (down >= total) return { total, down: total, installment: 0, count: 0, downPct: 100, cash: true, extraCount: 0, extraAmt: 0, extraTotal: 0, freq: cp.freq, maint };
    const ex = cp.extra, extraCount = ex ? cp.years * C.extras.perYear[ex.kind] : 0;
    let extraAmt = ex ? (ex.mode === 'amt' ? Math.round(ex.amt || 0) : Math.round(total * ex.pct / 100)) : 0;
    extraAmt = Math.min(extraAmt, Math.floor(Math.max(0, total - down) / Math.max(1, extraCount)));
    const extraTotal = extraCount * extraAmt, count = cp.years * FQ[cp.freq];
    return { total, down, downPct, installment: Math.max(0, Math.round((total - down - extraTotal) / count)), count, extraCount, extraAmt, extraTotal, freq: cp.freq, maint };
  }

  /** One picked plan (registered {id} or custom {id:'custom', cp}) -> the same description object the app uses. null = this plan has no price for this unit any more. */
  function entryInfo(unit, e, disc) {
    const T = t();
    if (e.id === 'custom') {
      if (!C || !e.cp) return null;
      const q = customQuote(unit, e.cp, disc);
      return { id: 'custom', q, name: T.customTitle, sub: q.cash ? T.customCash : `${T.years(e.cp.years)} · ${T.downPct(q.downPct)}`, freq: e.cp.freq,
        extraText: q.extraCount ? `${T.extraEvery[e.cp.extra.kind]}: ${T.nPay(q.extraCount)}` : null };
    }
    const p = P.plans.find(x => x.id === e.id); if (!p) return null;
    const q = quote(unit, p, disc); if (!q) return null;
    return p.kind === 'cash' ? { id: p.id, q, name: planName(p, getLang()) || T.cash, sub: T.downPct(100), freq: null } : { id: p.id, q, name: planName(p, getLang()) || T.years(p.years), sub: T.downPct(p.down), freq: p.freq };
  }
  /** Registered plans in the dashboard's order, custom last. */
  const orderPicks = list => { const idx = e => e.id === 'custom' ? 1e6 : P.plans.findIndex(p => p.id === e.id); return [...list].sort((a, b) => idx(a) - idx(b)); };
  return { quote, customQuote, entryInfo, orderPicks, listPrice };
}
