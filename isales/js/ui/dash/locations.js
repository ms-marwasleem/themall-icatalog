import { h } from '../dom.js';
import { tipBox, tipHead } from './layout.js';
import { db, addLocation, renameLocation, deleteLocation, unitsAt, isAdmin } from '../../data/db.js';
import { dt, errMsg } from './dt.js';
import { txtIn, done } from './fields.js';
import { formDlg, ask, toast } from '../dialog.js';
import { getLang } from '../../i18n.js';

/** Names of the unit locations (front / back / on the plaza ...): the ONE place they are added, renamed or deleted; which unit sits where is set in the Units table. Admin only. Changes flow live into the units table, the price-per-m² grid and the tool filters. */
export function locationNames({ user, redraw }) {
  const D = dt(), L = D.lc;
  if (!isAdmin(user)) return h('div.empty', {}, D.errors.denied);
  const rename = (l, patch) => { const r = renameLocation(user, l.id, { ar: l.ar, en: l.en, ...patch }); if (r.err) { setTimeout(redraw, 0); return r; } return { msg: D.saved }; };
  const addBtn = h('button.btn.primary.sm', { onclick: () => formDlg(L.add, [{ key: 'ar', label: L.nameAr, type: 'text', value: '' }, { key: 'en', label: L.nameEn, type: 'text', value: '', dir: 'ltr' }],
    v => { const r = addLocation(user, v); if (r.err) return errMsg(r.err); toast(D.saved); }, { okLabel: D.add }) }, '+ ' + L.add);
  const rows = db.project.locations.map(l => h('tr', {}, h('td', {}, txtIn(l.ar, v => rename(l, { ar: v }), { w: '14rem' })), h('td', {}, txtIn(l.en, v => rename(l, { en: v }), { w: '14rem' })),
    h('td.ro', {}, String(unitsAt(l.id))),
    h('td', {}, h('button.pill.sm.danger', { onclick: async () => { const n = unitsAt(l.id); if (!await ask(L.delTitle, L.delMsg(l[getLang()] || l.ar, n), D.delete)) return; const r = deleteLocation(user, l.id); r.err ? toast(errMsg(r.err), true) : toast(D.saved); } }, D.delete))));
  return h('div.loc-panel', {}, h('div.dt-bar', {}, tipBox(L.intro), addBtn),
    h('div.dt-wrap', {}, h('table.dt', {}, h('thead', {}, h('tr', {}, [L.nameAr, L.nameEn, L.units, ''].map(x => h('th', {}, x)))), h('tbody', {}, rows.length ? rows : h('tr', {}, h('td.empty-row', { colspan: 4 }, L.none))))));
}
