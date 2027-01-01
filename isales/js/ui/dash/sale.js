import { h } from '../dom.js';
import { db, ppmFor } from '../../data/db.js';
import { getLang } from '../../i18n.js';
import { latinDigits } from '../../core/text.js';
import { planName } from '../../core/plan.js';
import { quote, customTotal, defaultCustom } from '../../core/pricing.js';
import { currencyWord } from '../../core/currency.js';
import { formDlg } from '../dialog.js';
import { dt } from './dt.js';

/* How a unit was sold: the sale record kept ON the unit. Every sales number (stats, reports, overview) uses its value. */
const L = {
  ar: { title: u => `بيانات بيع الوحدة ${u}`, note: 'سجّل كيف بيعت الوحدة؛ تُحسب بهذه القيمة كل الإحصائيات والتقارير.', how: 'طريقة البيع', plan: 'خطة جاهزة', custom: 'خطة مخصصة', ppm: 'سعر المتر مباشرة', pick: 'الخطة', years: 'عدد السنوات', down: 'نسبة المقدم %', freq: 'نظام القسط', ppmIn: 'سعر المتر', value: 'القيمة النهائية', noPlans: 'لا توجد خطة لها سعر لهذه الوحدة', bad: 'أدخل بيانات صحيحة للبيع', ok: 'تأكيد', yrs: n => `${n} سنوات` },
  en: { title: u => `Sale details of unit ${u}`, note: 'Record how the unit was sold; every statistic and report uses this value.', how: 'Sold on', plan: 'Registered plan', custom: 'Custom plan', ppm: 'Price per m² typed', pick: 'Plan', years: 'Years', down: 'Down payment %', freq: 'Installment system', ppmIn: 'Price per m²', value: 'Final value', noPlans: 'No plan has a price for this unit', bad: 'Enter valid sale details', ok: 'Confirm', yrs: n => `${n} years` }
};
const num = v => parseFloat(latinDigits(String(v ?? '')).replace(',', '.'));
const nf = n => Math.round(n).toLocaleString('en-US');
/** Short readable description of a sale record (for the units table and the log). */
export function saleText(s, lang = getLang() === 'en' ? 'en' : 'ar') {
  if (!s) return ''; const T = L[lang], D = dt();
  const how = s.kind === 'plan' ? (planName(db.project.plans.find(p => p.id === s.planId), lang) || T.plan) : s.kind === 'custom' ? `${T.custom} · ${T.yrs(s.custom?.years)} · ${s.custom?.downPct}%` : `${T.ppm} · ${nf(s.ppm)}`;
  return `${how} · ${nf(s.value)} ${currencyWord(db.project.currency, lang)}`;
}
/**
 * Asks how the unit was sold and resolves with the sale record. Cancelling resolves with undefined, so the flow that asked stops.
 * `cur` = the existing sale record when it is being edited.
 */
export function saleDlg(user, u, cur) {
  const lang = getLang() === 'en' ? 'en' : 'ar', T = L[lang], D = dt(), P = db.project, C = P.customPlan, F = P.frequencies;
  const plans = P.plans.filter(p => ppmFor(u, p.id) > 0), cur0 = cur || null;
  let kind = cur0?.kind || 'plan'; if (kind === 'plan' && !plans.length) kind = 'ppm';
  const planSel = h('select.dsel', {}, plans.map(p => h('option', { value: p.id, selected: cur0?.planId ? p.id === cur0.planId : p.id === P.defaultPlanId }, planName(p, lang) || (p.kind === 'cash' ? D.pl.cash : D.pl.yearsN(p.years)))));
  const dc = cur0?.custom ? { ...defaultCustom(C), ...cur0.custom, downMode: 'pct' } : defaultCustom(C);
  const years = h('select.dsel', {}, ...Array.from({ length: C.years.max - C.years.min + 1 }, (_, i) => C.years.min + i).map(y => h('option', { value: y, selected: y === dc.years }, T.yrs(y))));
  const down = h('input.numin', { inputmode: 'decimal', dir: 'ltr', value: dc.downPct }), freq = h('select.dsel', {}, C.frequencies.map(f => h('option', { value: f, selected: f === dc.freq }, (D.pl.freqs || {})[f] || f)));
  const ppm = h('input.numin', { inputmode: 'decimal', dir: 'ltr', placeholder: T.ppmIn, value: cur0?.kind === 'ppm' ? cur0.ppm : '' });
  const out = h('div.saleval', {}), box = h('div.salebox');
  const fld = (label, el) => h('div.fld', {}, h('label', {}, label), el);
  const panes = { plan: fld(T.pick, planSel), custom: h('div', {}, fld(T.years, years), fld(T.down, down), fld(T.freq, freq)), ppm: fld(T.ppmIn, ppm) };
  const calc = () => {
    if (kind === 'plan') { const p = plans.find(x => x.id === planSel.value); const q = p && quote(u, p, F); return q ? { kind, planId: p.id, ppm: ppmFor(u, p.id), value: q.total } : null; }
    if (kind === 'custom') { const cp = { ...defaultCustom(C), years: +years.value, downMode: 'pct', downPct: num(down.value), freq: freq.value }; if (!(cp.downPct >= C.down.min && cp.downPct <= C.down.max)) return null; const v = customTotal(u, cp, C); return v > 0 ? { kind, custom: { years: cp.years, downPct: cp.downPct, freq: cp.freq }, ppm: Math.round(v / u.area), value: v } : null; }
    const m = num(ppm.value); return m > 0 ? { kind, ppm: m, value: Math.round(m * u.area) } : null;
  };
  const paint = () => { for (const k of Object.keys(panes)) panes[k].hidden = k !== kind; tabs.forEach(([k, b]) => b.classList.toggle('on', k === kind)); const r = calc(); out.textContent = r ? `${T.value}: ${nf(r.value)} ${currencyWord(P.currency, lang)}` : (kind === 'plan' && !plans.length ? T.noPlans : ''); };
  const tabs = ['plan', 'custom', 'ppm'].map(k => [k, h('button.pill.sm', { type: 'button', onclick: () => { kind = k; paint(); } }, T[k])]);
  [planSel, years, freq].forEach(e => e.addEventListener('change', paint)); [down, ppm].forEach(e => e.addEventListener('input', paint));
  box.append(h('div.chips', {}, ...tabs.map(x => x[1])), ...Object.values(panes), out); paint();
  return new Promise(res => formDlg(T.title(u.code), [{ key: 'x', type: 'info', label: T.how, value: box, noFocus: true }], () => {
    const r = calc(); if (!r) return T.bad;
    res({ ...r, at: Date.now(), by: user.id, byName: user.name });
  }, { okLabel: T.ok, note: T.note, onCancel: () => res(undefined) }));
}
