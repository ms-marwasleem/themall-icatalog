import { h } from '../dom.js';
import { db, updateUnit, can, isAdmin, listPriceOf } from '../../data/db.js';
import { dt, errMsg } from './dt.js';
import { dtable } from './table.js';
import { formDlg, ask, notice, toast } from '../dialog.js';
import { t, getLang } from '../../i18n.js';

const STAT = ['available', 'reserved', 'sold'], ACTS = ['shop', 'restaurant', 'office', 'clothes', 'homeware', 'electronics', 'mobiles'];
const nf = n => Math.round(n).toLocaleString('en-US');
/** Units table: status, area, dimensions (W x L), price/m2, position, activity. Each cell is editable only if the user's permissions allow it. */
export function unitsPage({ user }) {
  const D = dt(), U = D.un, T = t(); let fFloor = '', fStatus = '';
  const admin = isAdmin(user);
  const canArea = can(user, 'area'), canPrice = can(user, 'price'), canStatus = STAT.some(s => can(user, 'status:' + s));
  if (!admin && !canArea && !canStatus) return h('div.empty', {}, U.readOnly);
  const commit = (u, patch, base) => { const r = updateUnit(user, u.code, patch, base); if (r.conflict) notice(U.confirmTitle, U.conflictMsg); return r; };
  const cols = [
    { key: 'code', label: U.code, type: 'ro', w: '8rem' },
    { key: 'floor', label: U.floor, type: 'select', get: u => admin ? u.floor : T.floorNames[u.floor], sort: u => db.project.floors.findIndex(f => f.code === u.floor), editable: () => admin, options: () => db.project.floors.map(f => ({ value: f.code, label: T.floorNames[f.code] })), w: '11rem' },
    { key: 'status', label: U.status, type: 'select', editable: () => canStatus, options: () => STAT.map(s => ({ value: s, label: D.stOne[s], disabled: !can(user, 'status:' + s) })), w: '11rem' },
    { key: 'area', label: `${U.area} (${T.m2})`, type: 'num', editable: () => canArea, w: '10rem' },
    { key: 'w', label: `${U.w} (${U.m})`, type: 'num', get: u => u.dims[0], editable: () => canArea, w: '9rem' },
    { key: 'l', label: `${U.l} (${U.m})`, type: 'num', get: u => u.dims[1], editable: () => canArea, w: '9rem' },
    { key: 'price', label: U.price, type: 'ro', get: u => nf(listPriceOf(u)), sort: u => listPriceOf(u), w: '13rem' },
    { key: 'loc', label: U.pos, type: 'select', get: u => u.loc || '', editable: () => admin, options: () => [{ value: '', label: U.noLoc, disabled: true }, ...db.project.locations.map(l => ({ value: l.id, label: l[getLang()] || l.ar }))], w: '10rem' },
    { key: 'acts', label: U.acts, type: 'node', sort: u => u.acts.join(), render: u => { const txt = u.acts.map(a => T.actNames[a]).join('، ') || '—'; return admin ? h('button.pill', { onclick: () => formDlg(`${u.code} · ${U.pickActs}`, [{ key: 'a', label: '', type: 'checks', value: u.acts, options: ACTS.map(a => ({ value: a, label: T.actNames[a] })) }], v => { if (!v.a.length) return D.errors.numBad; const r = updateUnit(user, u.code, { acts: v.a }); if (r.err) return errMsg(r.err); toast(D.saved); }, { okLabel: D.save }) }, txt) : h('span.ro', {}, txt); }, w: '16rem' }
  ];
  const onEdit = (u, c, v) => {
    if (c.key === 'status') { if (v === u.status) return; const base = u.rev; return ask(U.confirmTitle, U.confirmStatus(u.code, D.stOne[u.status], D.stOne[v])).then(yes => { if (!yes) return; const r = commit(u, { status: v }, base); return r.err ? r : undefined; }); }
    if (c.key === 'area') { if (!(v > 0)) return { err: 'numBad' }; if (v === u.area) return; const base = u.rev; return ask(U.confirmTitle, U.confirmArea(u.code, u.area, v)).then(yes => { if (!yes) return; const r = commit(u, { area: v }, base); return r.err ? r : undefined; }); }
    if (c.key === 'w') return commit(u, { dims: [v, u.dims[1]] }); if (c.key === 'l') return commit(u, { dims: [u.dims[0], v] });
    if (c.key === 'loc') return commit(u, { loc: v });
    if (c.key === 'floor') return v === u.floor ? undefined : commit(u, { floor: v });
    return commit(u, { [c.key]: v });
  };
  const chip = (on, label, fn) => h('button.pill.sm' + (on ? '.on' : ''), { onclick: fn }, label);
  const filters = h('div.chips'); let tbl;
  const drawF = () => filters.replaceChildren(chip(!fFloor, U.all, () => { fFloor = ''; drawF(); tbl.refresh(); }), ...db.project.floors.map(f => chip(fFloor === f.code, T.floorNames[f.code], () => { fFloor = f.code; drawF(); tbl.refresh(); })),
    h('span.sep'), chip(!fStatus, U.all, () => { fStatus = ''; drawF(); tbl.refresh(); }), ...STAT.map(s => chip(fStatus === s, D.stOne[s], () => { fStatus = s; drawF(); tbl.refresh(); })));
  drawF();
  tbl = dtable({ cols, rows: () => Object.values(db.units).filter(u => (!fFloor || u.floor === fFloor) && (!fStatus || u.status === fStatus)), searchKeys: ['code'], searchPh: U.searchUnits, onEdit, count: U.cnt });
  return h('div.ued', {}, filters, tbl);
}
