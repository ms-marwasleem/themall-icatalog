import { h } from '../dom.js';
import { pageHead } from './layout.js';
import { rowActions } from './actionmenu.js';
import { db, onChange, addLocation, renameLocation, deleteLocation, unitsAt, isAdmin } from '../../data/db.js';
import { dt, errMsg } from './dt.js';
import { txtIn, done } from './fields.js';
import { formDlg, ask, toast, modal } from '../dialog.js';
import { getLang } from '../../i18n.js';

/** Names of the unit locations (front / back / on the plaza ...): the ONE place they are added, renamed or deleted; which unit sits where is set in the Units table. Admin only. Changes flow live into the units table, the price-per-m² grid and the tool filters. */
export function locationNames({ user, redraw, title }) {
  const D = dt(), L = D.lc;
  if (!isAdmin(user)) return h('div.empty', {}, D.errors.denied);
  const rename = (l, patch) => { const r = renameLocation(user, l.id, { ar: l.ar, en: l.en, ...patch }); if (r.err) { setTimeout(redraw, 0); return r; } return { msg: D.saved }; };
  const addBtn = h('button.btn.primary.sm', { onclick: () => formDlg(L.add, [{ key: 'ar', label: L.nameAr, type: 'text', value: '' }, { key: 'en', label: L.nameEn, type: 'text', value: '', dir: 'ltr' }],
    v => { const r = addLocation(user, v); if (r.err) return errMsg(r.err); toast(D.saved); }, { okLabel: D.add }) }, '+ ' + L.add);
  const rows = db.project.locations.map(l => h('tr', {}, h('td', {}, txtIn(l.ar, v => rename(l, { ar: v }), { w: '100%' })), h('td', {}, txtIn(l.en, v => rename(l, { en: v }), { w: '100%' })),
    h('td.ro', {}, String(unitsAt(l.id))),
    h('td', {}, rowActions([], { what: l[getLang()] || l.ar, title: L.delTitle, msg: L.delMsg(l[getLang()] || l.ar, unitsAt(l.id)), run: () => { const r = deleteLocation(user, l.id); r.err ? toast(errMsg(r.err), true) : toast(D.saved); } }))));
  return h('div.loc-panel', {}, pageHead(title, L.intro, addBtn),
    h('div.dt-wrap', {}, h('table.dt', {}, h('thead', {}, h('tr', {}, [L.nameAr, L.nameEn, L.units, ''].map(x => h('th', {}, x)))), h('tbody', {}, rows.length ? rows : h('tr', {}, h('td.empty-row', { colspan: 4 }, L.none))))));
}

/** The ONE management window for unit locations: opened by the small button above the units table and above the price-per-m² table (and shown inline in its own tab). The data is db.project.locations only; when the window closes, `onClose` redraws the page underneath. */
export function manageLocationsDlg(user, onClose) {
  const D = dt(), box = h('div.loc-dlg'), draw = () => box.replaceChildren(locationNames({ user, redraw: draw, title: D.un.manageLoc }));
  const off = onChange(() => { if (!document.contains(box)) return off(); if (box.contains(document.activeElement) && /INPUT/.test(document.activeElement.tagName)) return; draw(); });
  draw(); modal([box], () => { off(); onClose?.(); });
}
/** The small button that opens the window (admin only; null for everyone else). */
export const manageLocationsBtn = (user, onClose) => isAdmin(user) ? h('button.pill.sm', { type: 'button', onclick: () => manageLocationsDlg(user, onClose) }, dt().un.manageLoc) : null;
/** The «مواقع الوحدات» tab: same component, inline. */
export function locationsPage({ user, redraw }) { return h('div.cpage', {}, locationNames({ user, redraw, title: dt().tabs.locs })); }
