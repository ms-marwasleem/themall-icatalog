import { h } from '../dom.js';
import { db, addFloor, updateFloor, moveFloor, reorderFloors, deleteFloor, unitsOnFloor, isAdmin } from '../../data/db.js';
import { geometry } from '../../data/units-geometry.js';
import { dt, errMsg } from './dt.js';
import { X } from './strings.js';
import { txtIn, numIn, done } from './fields.js';
import { formDlg, ask, toast } from '../dialog.js';

/** Floors: add, name and delete floors. Everything that depends on floors (units table, price grid, home-page counts, floor ruler, filters) follows this list. Admin only. */
export function floorsPage({ user, redraw }) {
  const D = dt(), F = X().fl;
  if (!isAdmin(user)) return h('div.empty', {}, D.errors.denied);
  const set = (f, patch) => { const r = updateFloor(user, f.code, patch); if (r.err) setTimeout(redraw, 0); return r.err ? r : { msg: D.saved }; };
  const addBtn = h('button.btn.primary.sm', { onclick: () => formDlg(F.add, [{ key: 'code', label: F.code, type: 'text', value: '', dir: 'ltr', hint: F.codeHint }, { key: 'ar', label: F.nameAr, type: 'text', value: '' }, { key: 'en', label: F.nameEn, type: 'text', value: '', dir: 'ltr' }],
    v => { const r = addFloor(user, v); if (r.err) return errMsg(r.err); toast(D.saved); }, { okLabel: D.add }) }, '+ ' + F.add);
  const L = db.project.floors;
  let drag = null;
  const rows = L.map((f, i) => h('tr.drow', { draggable: 'true', ondragstart: e => { drag = f.code; e.dataTransfer.effectAllowed = 'move'; }, ondragover: e => e.preventDefault(), ondrop: e => { e.preventDefault(); if (drag) reorderFloors(user, drag, f.code); drag = null; } },
    h('td.ro.num', {}, f.code),
    h('td', {}, txtIn(f.name.ar, v => set(f, { ar: v }), { w: '14rem' })), h('td', {}, txtIn(f.name.en, v => set(f, { en: v }), { w: '14rem', dir: 'ltr' })),
    h('td.ro.num', {}, String(unitsOnFloor(f.code))),
    ...['restrooms', 'prayer', 'escalators'].map(k => h('td', {}, numIn(f[k], v => v >= 0 ? set(f, { [k]: v }) : { err: 'numBad' }, { w: '7rem' }))),
    h('td.ro', {}, geometry[f.code] ? F.yes : F.no),
    h('td', {}, h('div.acts', {},
      h('button.pill.sm', { disabled: i === 0, onclick: () => { moveFloor(user, f.code, -1); } }, '▲'), h('button.pill.sm', { disabled: i === L.length - 1, onclick: () => { moveFloor(user, f.code, 1); } }, '▼'),
      h('button.pill.sm.danger', { onclick: async () => { const n = unitsOnFloor(f.code); if (n) return toast(F.hasUnits(n), true); if (!await ask(F.delTitle, F.delMsg(f.name[document.documentElement.lang === 'en' ? 'en' : 'ar']), D.delete)) return; const r = deleteFloor(user, f.code); r.err ? toast(errMsg(r.err), true) : toast(D.saved); } }, D.delete)))));
  return h('div.cpage', {}, h('div.dt-bar', {}, h('span.sub', {}, F.intro), addBtn),
    h('div.dt-wrap', {}, h('table.dt', {}, h('thead', {}, h('tr', {}, [F.code, F.nameAr, F.nameEn, F.units, F.wc, F.prayer, F.esc, F.hasPlan, ''].map(x => h('th', {}, x)))), h('tbody', {}, rows))),
    h('div.sub.dim', {}, F.note));
}
