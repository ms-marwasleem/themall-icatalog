import { h } from '../dom.js';
import { db, ppmFor, updateUnit, can } from '../../data/db.js';
import { getLang } from '../../i18n.js';
import { latinDigits } from '../../core/text.js';
import { planName } from '../../core/plan.js';
import { quote, customTotal, customQuote, defaultCustom } from '../../core/pricing.js';
import { currencyWord } from '../../core/currency.js';
import { fmtDate } from '../../core/date.js';
import { formDlg, modal, notice, toast } from '../dialog.js';
import { store, refresh, serverMode } from '../../clients.js';
import { dt, errMsg } from './dt.js';

/* How a unit was sold: the sale record kept ON the unit. Every sales number (stats, reports, overview) uses its value.
   plan   -> { kind, planId, ppm, value, payments }            (payments = the plan's extra payments at the time of sale)
   custom -> { kind, custom: { years, downPct, freq, extra }, ppm, value }
   ppm    -> { kind, ppm, value }            + at, by, byName, client */
const L = {
  ar: { title: u => `بيانات بيع الوحدة ${u}`, note: 'سجّل كيف بيعت الوحدة؛ تُحسب بهذه القيمة كل الإحصائيات والتقارير.', how: 'طريقة البيع', plan: 'خطة جاهزة', custom: 'خطة مخصصة', ppm: 'سعر المتر مباشرة', pick: 'الخطة', years: 'عدد السنوات', down: 'نسبة المقدم %', freq: 'نظام القسط', ppmIn: 'سعر المتر', value: 'القيمة النهائية', noPlans: 'لا توجد خطة لها سعر لهذه الوحدة', bad: 'أدخل بيانات صحيحة للبيع', ok: 'تأكيد', yrs: n => `${n} سنوات`,
    extra: 'دفعات إضافية', none: 'بدون', each: 'قيمة كل دفعة', byPct: 'نسبة %', byAmt: 'قيمة', kinds: { yearly: 'سنوية', semi: 'نصف سنوية', quarterly: 'ربع سنوية' }, nPay: n => `${n} دفعة`, planPays: 'الدفعات الإضافية للخطة', noPays: 'لا توجد دفعات إضافية', once: 'مرة واحدة',
    dTitle: u => `بيانات بيع الوحدة ${u}`, sMethod: 'طريقة البيع والخطة', sClient: 'العميل', sWho: 'التسجيل', edit: 'تعديل', save: 'حفظ', cancel: 'إلغاء', close: 'إغلاق', add: 'إضافة', method: 'طريقة البيع', planL: 'الخطة', downPct: 'المقدم', ppmL: 'سعر المتر', valueL: 'القيمة النهائية', dateL: 'التاريخ', empL: 'الموظف', clientL: 'العميل', noClient: 'غير محدد', noRecord: 'بيعت قبل تسجيل بيانات البيع', saved: 'تم الحفظ ✓', conflict: 'عُدِّلت الوحدة من مستخدم آخر قبلك، وأُرسل تعديلك إلى مديرك لاتخاذ القرار.' },
  en: { title: u => `Sale details of unit ${u}`, note: 'Record how the unit was sold; every statistic and report uses this value.', how: 'Sold on', plan: 'Registered plan', custom: 'Custom plan', ppm: 'Price per m² typed', pick: 'Plan', years: 'Years', down: 'Down payment %', freq: 'Installment system', ppmIn: 'Price per m²', value: 'Final value', noPlans: 'No plan has a price for this unit', bad: 'Enter valid sale details', ok: 'Confirm', yrs: n => `${n} years`,
    extra: 'Extra payments', none: 'None', each: 'Each payment', byPct: '% of price', byAmt: 'Amount', kinds: { yearly: 'Yearly', semi: 'Semi-annual', quarterly: 'Quarterly' }, nPay: n => `${n} payments`, planPays: 'Extra payments of the plan', noPays: 'No extra payments', once: 'One-time',
    dTitle: u => `Sale details of unit ${u}`, sMethod: 'Sale method and plan', sClient: 'Client', sWho: 'Record', edit: 'Edit', save: 'Save', cancel: 'Cancel', close: 'Close', add: 'Add', method: 'Sold on', planL: 'Plan', downPct: 'Down payment', ppmL: 'Price per m²', valueL: 'Final value', dateL: 'Date', empL: 'Employee', clientL: 'Client', noClient: 'Not set', noRecord: 'Sold before sale details were recorded', saved: 'Saved ✓', conflict: 'Someone else changed this unit first. Your change was sent to your manager to decide.' }
};
const lg = () => (getLang() === 'en' ? 'en' : 'ar');
const num = v => parseFloat(latinDigits(String(v ?? '')).replace(',', '.'));
const nf = n => Math.round(n).toLocaleString('en-US');
const FREQS = () => dt().pl.freqs || {};
/** One named extra payment as text: «name · 5 × 1,000,000». */
const payText = (x, T) => `${x.name || T.extra} · ${x.mode === 'every' ? `${T.nPay(x.count)} × ${nf(x.each)} (${T.kinds[x.every] || x.every})` : `${nf(x.each)} (${T.once})`}`;
/** Short readable description of a sale record (for the units table and the log). */
export function saleText(s, lang = lg()) {
  if (!s) return ''; const T = L[lang];
  const how = s.kind === 'plan' ? (planName(db.project.plans.find(p => p.id === s.planId), lang) || T.plan) : s.kind === 'custom' ? `${T.custom} · ${T.yrs(s.custom?.years)} · ${s.custom?.downPct}%${s.custom?.extra ? ` · ${T.extra}` : ''}` : `${T.ppm} · ${nf(s.ppm)}`;
  return `${how} · ${nf(s.value)} ${currencyWord(db.project.currency, lang)}`;
}

/**
 * The sale form (method tabs + the fields of each method) used by the «بيانات البيع» dialog AND by the details popup.
 * Returns { node, get() } — get() is the record core (kind, plan / custom data, ppm, value) or null when the data is not valid.
 */
export function saleEditor(u, cur0, lang = lg()) {
  const T = L[lang], D = dt(), P = db.project, C = P.customPlan, F = P.frequencies, cur = cur0 || null;
  const plans = P.plans.filter(p => ppmFor(u, p.id) > 0);
  let kind = cur?.kind || 'plan'; if (kind === 'plan' && !plans.length) kind = 'ppm';
  const planSel = h('select.dsel', {}, plans.map(p => h('option', { value: p.id, selected: cur?.planId ? p.id === cur.planId : p.id === P.defaultPlanId }, planName(p, lang) || (p.kind === 'cash' ? D.pl.cash : D.pl.yearsN(p.years)))));
  const planPays = h('div.salepays', {});
  const dc = cur?.custom ? { ...defaultCustom(C), ...cur.custom, downMode: 'pct' } : defaultCustom(C);
  const years = h('select.dsel', {}, ...Array.from({ length: C.years.max - C.years.min + 1 }, (_, i) => C.years.min + i).map(y => h('option', { value: y, selected: y === dc.years }, T.yrs(y))));
  const down = h('input.numin', { inputmode: 'decimal', dir: 'ltr', value: dc.downPct }), freq = h('select.dsel', {}, C.frequencies.map(f => h('option', { value: f, selected: f === dc.freq }, FREQS()[f] || f)));
  // the extra payment of a custom plan: exactly the tool's custom plan page (none, or one kind + % of price / an amount)
  const ex0 = dc.extra, extraKind = h('select.dsel', {}, h('option', { value: '', selected: !ex0 }, T.none), ...C.extras.kinds.map(k => h('option', { value: k, selected: ex0?.kind === k }, T.kinds[k] || k)));
  let exMode = ex0?.mode || 'pct'; const exVal = h('input.numin', { inputmode: 'decimal', dir: 'ltr', value: ex0 ? (exMode === 'amt' ? ex0.amt : ex0.pct) : '' });
  const exBtns = [['pct', T.byPct], ['amt', T.byAmt]].map(([m, l]) => h('button.pill.sm', { type: 'button', onclick: () => { exMode = m; paint(); } }, l));
  const exBox = h('div.salebox', {}, h('div.chips', {}, ...exBtns), fldOf(T.each, exVal));
  const ppm = h('input.numin', { inputmode: 'decimal', dir: 'ltr', placeholder: T.ppmIn, value: cur?.kind === 'ppm' ? cur.ppm : '' });
  const out = h('div.saleval', {}), box = h('div.salebox');
  function fldOf(label, el) { return h('div.fld', {}, h('label', {}, label), el); }
  const panes = { plan: h('div', {}, fldOf(T.pick, planSel), planPays), custom: h('div.salebox', {}, fldOf(T.years, years), fldOf(T.down, down), fldOf(T.freq, freq), fldOf(T.extra, extraKind), exBox), ppm: fldOf(T.ppmIn, ppm) };
  const customIn = () => { const cp = { ...defaultCustom(C), years: +years.value, downMode: 'pct', downPct: num(down.value), freq: freq.value }; if (extraKind.value) cp.extra = { kind: extraKind.value, mode: exMode, pct: exMode === 'pct' ? num(exVal.value) : 0, amt: exMode === 'amt' ? num(exVal.value) : 0 }; return cp; };
  const calc = () => {
    if (kind === 'plan') { const p = plans.find(x => x.id === planSel.value); const q = p && quote(u, p, F); return q ? { kind, planId: p.id, ppm: ppmFor(u, p.id), value: q.total, payments: (q.payments || []).map(x => ({ name: x.name, each: x.each, count: x.count, mode: x.mode, every: x.every, due: x.due })) } : null; }
    if (kind === 'custom') {
      const cp = customIn(); if (!(cp.downPct >= C.down.min && cp.downPct <= C.down.max)) return null;
      if (cp.extra && !((cp.extra.mode === 'amt' ? cp.extra.amt : cp.extra.pct) > 0)) return null;
      const v = customTotal(u, cp, C); if (!(v > 0)) return null;
      const q = customQuote(u, cp, C, F), custom = { years: cp.years, downPct: cp.downPct, freq: cp.freq };
      if (cp.extra) custom.extra = { kind: cp.extra.kind, mode: cp.extra.mode, ...(cp.extra.mode === 'amt' ? { amt: cp.extra.amt } : { pct: cp.extra.pct }), count: q.extraCount, amt: q.extraAmt, total: q.extraTotal };
      return { kind, custom, ppm: Math.round(v / u.area), value: v };
    }
    const m = num(ppm.value); return m > 0 ? { kind, ppm: m, value: Math.round(m * u.area) } : null;
  };
  const paint = () => {
    for (const k of Object.keys(panes)) panes[k].hidden = k !== kind; tabs.forEach(([k, b]) => b.classList.toggle('on', k === kind));
    exBtns.forEach((b, i) => b.classList.toggle('on', ['pct', 'amt'][i] === exMode)); exBox.hidden = !extraKind.value;
    const p = plans.find(x => x.id === planSel.value), q = p && quote(u, p, F), pays = q?.payments || [];
    planPays.replaceChildren(...(kind === 'plan' && q ? [h('div.sub.dim', {}, pays.length ? T.planPays : T.noPays), ...pays.map(x => h('div.sub', {}, payText(x, T)))] : []));
    const r = calc(); out.textContent = r ? `${T.value}: ${nf(r.value)} ${currencyWord(P.currency, lang)}` : (kind === 'plan' && !plans.length ? T.noPlans : '');
  };
  const tabs = ['plan', 'custom', 'ppm'].map(k => [k, h('button.pill.sm', { type: 'button', onclick: () => { kind = k; paint(); } }, T[k])]);
  [planSel, years, freq, extraKind].forEach(e => e.addEventListener('change', paint)); [down, ppm, exVal].forEach(e => e.addEventListener('input', paint));
  box.append(h('div.chips', {}, ...tabs.map(x => x[1])), ...Object.values(panes), out); paint();
  return { node: box, get: calc };
}

/**
 * Asks how the unit was sold and resolves with the sale record. Cancelling resolves with undefined, so the flow that asked stops.
 * `cur` = the existing sale record when it is being edited.
 */
export function saleDlg(user, u, cur) {
  const lang = lg(), T = L[lang], ed = saleEditor(u, cur, lang);
  return new Promise(res => formDlg(T.title(u.code), [{ key: 'x', type: 'info', label: T.how, value: ed.node, noFocus: true }], () => {
    const r = ed.get(); if (!r) return T.bad;
    res({ ...r, at: Date.now(), by: user.id, byName: user.name, ...(cur?.client ? { client: cur.client } : {}) });
  }, { okLabel: T.ok, note: T.note, onCancel: () => res(undefined) }));
}

/** The lines that describe the plan / price of a sale record: [label, text]. */
function planRows(s, u, T, lang) {
  const P = db.project, cur = currencyWord(P.currency, lang), rows = [];
  if (s.kind === 'plan') {
    const p = P.plans.find(x => x.id === s.planId), D = dt();
    rows.push([T.planL, planName(p, lang) || (p ? (p.kind === 'cash' ? D.pl.cash : D.pl.yearsN(p.years)) : '—')]);
    if (p && p.kind !== 'cash') { if (planName(p, lang)) rows.push([T.years, T.yrs(p.years)]); rows.push([T.downPct, `${p.down}%`]); if (p.freq && p.freq !== 'none') rows.push([T.freq, FREQS()[p.freq] || p.freq]); }
    const pays = s.payments || (p ? quote(u, p, P.frequencies)?.payments : null) || [];
    rows.push([T.extra, pays.length ? pays.map(x => payText(x, T)).join('\n') : T.noPays]);
  } else if (s.kind === 'custom') {
    const c = s.custom || {}; rows.push([T.years, T.yrs(c.years)], [T.downPct, `${c.downPct}%`], [T.freq, FREQS()[c.freq] || c.freq || '—'], [T.extra, c.extra ? `${T.kinds[c.extra.kind] || c.extra.kind} · ${c.extra.mode === 'amt' ? nf(c.extra.amt) + ' ' + cur : c.extra.pct + '%'}${c.extra.count ? ` · ${T.nPay(c.extra.count)} × ${nf(c.extra.amt)} ${cur}` : ''}` : T.none]);
  }
  return rows;
}

/**
 * The popup of ALL recorded sale data of a unit, in sections. Each section is edited in place (save / cancel).
 * onChange() runs after a saved edit so the table behind redraws.
 */
export function saleDetailsDlg(user, u0, onChange) {
  const lang = lg(), T = L[lang], P = db.project, cur = currencyWord(P.currency, lang), may = can(user, 'status:sold');
  const body = h('div.saledet', {}); let close;
  const U = () => db.units[u0.code] || u0;
  const commit = patch => { const u = U(), r = updateUnit(user, u.code, { sale: patch }, u.rev); if (r.err) { toast(errMsg(r.err), true); return false; } if (r.conflict) { notice(T.dTitle(u.code), T.conflict); return true; } toast(T.saved); onChange?.(); return true; };
  const row = (label, val) => h('div.saledet-row', {}, h('span.dim', {}, label), h('b', { style: { whiteSpace: 'pre-line' } }, val));
  const section = (title, rows, onEdit) => h('section.saledet-sec', {}, h('div.saledet-h', {}, h('h4', {}, title), onEdit && may ? h('button.pill.sm', { type: 'button', onclick: onEdit }, T.edit) : null), ...rows.map(r => row(...r)));
  const editing = (title, node, onSave) => { const sec = h('section.saledet-sec.editing', {}, h('div.saledet-h', {}, h('h4', {}, title)), node, h('div.btn-row', {}, h('button.btn', { type: 'button', onclick: () => draw() }, T.cancel), h('button.btn.primary', { type: 'button', onclick: () => { const ok = onSave(); if (ok === false) return; draw(); } }, T.save))); return sec; };
  const editMethod = () => { const u = U(), s = u.sale, ed = saleEditor(u, s, lang); return editing(T.sMethod, ed.node, () => { const r = ed.get(); if (!r) { toast(T.bad, true); return false; } return commit({ ...s, ...r, planId: r.kind === 'plan' ? r.planId : undefined, payments: r.kind === 'plan' ? r.payments : undefined, custom: r.kind === 'custom' ? r.custom : undefined, at: s?.at || Date.now() }); }); };
  const editClient = () => {
    const u = U(), s = u.sale, sel = h('select.dsel', {}, h('option', { value: '' }, T.noClient), ...store.list.map(c => h('option', { value: c.id, selected: s?.client?.id === c.id }, [c.name || c.phone, c.phone].filter(Boolean).join(' · '))));
    return editing(T.sClient, h('div.fld', {}, h('label', {}, T.clientL), sel), () => { const c = store.list.find(x => x.id === sel.value); const n = { ...s }; if (c) n.client = { id: c.id, name: c.name || c.phone }; else delete n.client; return commit(n); });
  };
  function draw() {
    const u = U(), s = u.sale;
    if (!s) { body.replaceChildren(h('div.sub.dim', {}, T.noRecord), may ? h('div.btn-row', {}, h('button.btn.primary', { type: 'button', onclick: () => saleDlg(user, u, null).then(sl => { if (sl) { commit(sl); draw(); } }) }, T.add)) : null); return; }
    const method = { plan: T.plan, custom: T.custom, ppm: T.ppm }[s.kind] || '—';
    body.replaceChildren(
      section(T.sMethod, [[T.method, method], ...planRows(s, u, T, lang), [T.ppmL, `${nf(s.ppm)} ${cur}`], [T.valueL, `${nf(s.value)} ${cur}`]], () => { body.replaceChild(editMethod(), body.children[0]); }),
      section(T.sClient, [[T.clientL, s.client?.name || T.noClient]], serverMode() ? () => { const go = () => body.replaceChild(editClient(), body.children[1]); store.loaded ? go() : refresh().then(go); } : null),
      section(T.sWho, [[T.dateL, fmtDate(s.at, true)], [T.empL, s.byName || '—']], null));
  }
  draw();
  close = modal([h('h3', {}, T.dTitle(u0.code)), body, h('div.btn-row', {}, h('button.btn', { type: 'button', onclick: () => close() }, T.close))], null, 'form.saledlg');
  return close;
}
