import { h } from '../dom.js';
import { tipHead } from './layout.js';
import { db, isAdmin, saveWaTemplates, saveQuoteTpl, saveMyTemplates } from '../../data/db.js';
import { dt, errMsg } from './dt.js';
import { X } from './strings.js';
import { N } from './strings2.js';
import { formDlg, toast, ask, askDelete } from '../dialog.js';
import { DEFAULT_QUOTE, waList } from '../../core/templates.js';
export { quoteTpl, fillQuote, waList, DEFAULT_QUOTE } from '../../core/templates.js';

/** Templates card. scope 'mine' = the signed-in user's own copy; 'default' = the company defaults (admin only). */
export function templatesCard({ user, scope, redraw }) {
  const D = dt(), R = X().cr, T = N().tp, mine = scope === 'mine';
  if (!mine && !isAdmin(user)) return null;
  const store = () => mine ? user.tpl || {} : db.project.quoteTpl || {};
  const savedMsg = r => { if (r.err) toast(errMsg(r.err), true); else { toast(D.saved); redraw?.(); } };
  const listDlg = () => { let closeList, list = (mine ? waList(user) : db.project.waTemplates || []).map(x => ({ ...x }));
    const box = h('div.srcs.tpls'), paint = () => box.replaceChildren(...list.map((x, i) => h('div.trow2', {}, h('input.numin.sm', { value: x.name, placeholder: R.waName, onchange: e => { x.name = e.target.value; } }), h('textarea.numin.ta', { placeholder: R.waText, onchange: e => { x.text = e.target.value; } }, x.text), h('button.pill.sm.danger', { onclick: async () => { if (!await askDelete(list[i].name)) return; list.splice(i, 1); paint(); } }, D.delete))),
      h('button.pill.sm', { onclick: () => { list.push({ id: 'w' + Math.random().toString(36).slice(2, 7), name: '', text: '' }); paint(); } }, '+ ' + R.waAdd),
      mine && user.tpl?.follow ? h('button.pill.sm', { onclick: async () => { if (!await ask(T.resetTitle, T.resetMsg, T.reset)) return; savedMsg(saveMyTemplates(user, { follow: null })); closeList?.(); } }, T.reset) : null); paint();
    closeList = formDlg(mine ? T.waMine : R.waEdit, [{ key: 'x', type: 'info', label: '', value: box }], () => { const r = mine ? saveMyTemplates(user, { follow: list }) : saveWaTemplates(user, list); if (r.err) return errMsg(r.err); savedMsg(r); }, { okLabel: D.save, note: R.waVars }); };
  const quoteDlg = kind => { const cur = (store()[kind] || (mine ? db.project.quoteTpl?.[kind] : null)) || {}, tas = {};
    const box = h('div.srcs.tpls', {}, ...['ar', 'en'].map(l => h('label.f', {}, h('span', {}, T.lang[l]), tas[l] = h('textarea.numin.ta', { rows: 6, dir: l === 'ar' ? 'rtl' : 'ltr', placeholder: DEFAULT_QUOTE[l] }, cur[l] || ''))),
      h('button.pill.sm', { type: 'button', onclick: () => { for (const l of ['ar', 'en']) tas[l].value = ''; } }, T.reset));
    formDlg(kind === 'wa' ? T.quoteWa : T.quoteMail, [{ key: 'x', type: 'info', label: '', value: box }], () => { const val = { ar: tas.ar.value.trim(), en: tas.en.value.trim() }, r = mine ? saveMyTemplates(user, { [kind]: val.ar || val.en ? val : null }) : saveQuoteTpl(user, kind, val); if (r.err) return errMsg(r.err); savedMsg(r); }, { okLabel: D.save, note: T.quoteVars }); };
  const row = (label, on, btn) => h('div.prow2.tplrow', {}, h('div.tplname', {}, h('span', {}, label), mine ? (on ? h('span.pill.sm.on', {}, T.custom) : h('span.dim.tplst', {}, T.original)) : null), btn);
  const quoteOn = k => !!(mine ? user.tpl?.[k] : db.project.quoteTpl?.[k]);
  return h('div.card2', {}, tipHead('h4', mine ? T.mineTitle : T.defTitle, mine ? T.mineIntro : T.defIntro),
    row(mine ? T.waMine : T.waDef, mine ? !!user.tpl?.follow : false, h('button.btn.sm', { onclick: listDlg }, D.edit)),
    row(T.quoteWa, quoteOn('wa'), h('button.btn.sm', { onclick: () => quoteDlg('wa') }, D.edit)),
    row(T.quoteMail, quoteOn('mail'), h('button.btn.sm', { onclick: () => quoteDlg('mail') }, D.edit)));
}
