import { h } from '../dom.js';
import { pageHead } from './layout.js';
import { trashBtn } from './actionmenu.js';
import { db, can, addPhase, renamePhase, setPhaseOpen, setPhaseUnits, deletePhase } from '../../data/db.js';
import { dt, errMsg } from './dt.js';
import { X } from './strings.js';
import { txtIn, done } from './fields.js';
import { formDlg, ask, toast } from '../dialog.js';
import { t } from '../../i18n.js';

/** Launch phases (مراحل الطرح): the project is released in parts. Units of a closed phase look "reserved" to clients; open phases show their real status. */
export function phasesPage({ user, redraw }) {
  const D = dt(), P = X().ph, T = t();
  if (!can(user, 'phases')) return h('div.empty', {}, D.errors.denied);
  const units = () => Object.values(db.units).sort((a, b) => String(a.code).localeCompare(String(b.code), 'en', { numeric: true }));
  const nOf = id => units().filter(u => u.phase === id).length;
  const unitOpts = id => units().map(u => ({ value: u.code, label: `${u.code} · ${T.floorNames[u.floor]}${u.phase && u.phase !== id ? ' · ' + (db.project.phases.find(p => p.id === u.phase)?.name || '') : ''}` }));
  const pickUnits = (name, id, cur, after) => formDlg(`${P.pick} · ${name}`, [{ key: 'c', label: P.pickHint, type: 'checks', value: cur, options: unitOpts(id) }], v => after(v.c), { okLabel: D.save });
  const addBtn = h('button.btn.primary.sm', { onclick: () => formDlg(P.add, [{ key: 'name', label: P.name, type: 'text', value: '' }], v => {
    const r = addPhase(user, { name: v.name }); if (r.err) return errMsg(r.err); toast(P.saved); setTimeout(() => pickUnits(r.phase.name, r.phase.id, [], c => { const q = setPhaseUnits(user, r.phase.id, c); if (q.err) return errMsg(q.err); toast(P.saved); }), 50); }, { okLabel: D.add }) }, '+ ' + P.add);
  const cards = db.project.phases.map(ph => {
    const n = nOf(ph.id), codes = units().filter(u => u.phase === ph.id).map(u => u.code);
    return h('div.card2.launchcard' + (ph.open ? '.on' : ''), {},
      h('div.phhead', {}, h('span.phname', {}, txtIn(ph.name, v => { const r = renamePhase(user, ph.id, v); if (r.err) setTimeout(redraw, 0); return r.err ? r : { msg: P.saved }; }, { w: '16rem' })),
        h('span.fchip.st-' + (ph.open ? 'available' : 'reserved'), {}, ph.open ? P.open : P.closed)),
      h('div.sub', {}, P.units + ': ', h('b', {}, P.unitsN(n)), codes.length ? ' — ' + codes.join('، ') : ''),
      h('div.acts.end', {}, h('button.btn.sm' + (ph.open ? '' : '.primary'), { onclick: () => { const r = setPhaseOpen(user, ph.id, !ph.open); done(r.err ? r : { msg: P.saved }); } }, ph.open ? P.closeIt : P.openIt),
        h('button.pill', { onclick: () => pickUnits(ph.name, ph.id, codes, c => { const r = setPhaseUnits(user, ph.id, c); if (r.err) return errMsg(r.err); toast(P.saved); }) }, P.pick),
        trashBtn({ what: ph.name, title: P.delTitle, msg: P.delMsg(ph.name, n), run: () => { const r = deletePhase(user, ph.id); r.err ? toast(errMsg(r.err), true) : toast(P.saved); } })));
  });
  const free = units().filter(u => !u.phase).length;
  return h('div.cpage', {}, pageHead(D.tabs.phases || P.tab, P.intro, addBtn), h('div.phgrid', {}, cards.length ? cards : h('div.empty', {}, P.none)), free && cards.length ? h('div.sub', {}, P.unassigned(free)) : null);
}
