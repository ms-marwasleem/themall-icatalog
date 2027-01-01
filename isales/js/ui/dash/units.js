import { currencyWord } from '../../core/currency.js';
import { alertDot } from './alerts.js';
import { h } from '../dom.js';
import { unitToClient } from './unitflow.js';
import { saleDlg, saleText } from './sale.js';
import { db, updateUnit, can, isAdmin, unitsIncomplete, listPriceOf, phaseOf, heldByPhase } from '../../data/db.js';
import { dt, errMsg } from './dt.js';
import { dtable } from './table.js';
import { formDlg, ask, notice, toast } from '../dialog.js';
import { t, getLang } from '../../i18n.js';
import { X } from './strings.js';
import { pageHead } from './layout.js';
import { manageLocationsBtn } from './locations.js';

const STAT = ['available', 'reserved', 'sold'], ACTS = ['shop', 'restaurant', 'office', 'clothes', 'homeware', 'electronics', 'mobiles'];
const nf = n => Math.round(n).toLocaleString('en-US');
/** Units table: status, area, dimensions (W x L), price/m2, position, activity. Each cell is editable only if the user's permissions allow it. */
export function unitsPage({ user, redraw }) {
  const D = dt(), U = D.un, T = t(); const PH = X().ph;
  const admin = isAdmin(user);
  const canArea = can(user, 'area'), canPrice = can(user, 'price'), canStatus = STAT.some(s => can(user, 'status:' + s)), canPhase = can(user, 'phases');
  if (!admin && !canArea && !canStatus && !canPhase) return h('div.empty', {}, U.readOnly);
  const commit = (u, patch, base) => { const r = updateUnit(user, u.code, patch, base); if (r.conflict) notice(U.confirmTitle, U.conflictMsg); return r; };
  const cols = [
    { key: 'code', label: U.code, type: 'ro', w: '8rem' },
    { key: 'floor', label: U.floor, type: 'ro', get: u => T.floorNames[u.floor], sort: u => u.floor, fopts: () => db.project.floors.map(f => ({ value: f.code, label: T.floorNames[f.code] })), fval: u => u.floor, w: '11rem' },
    { key: 'status', label: U.status, type: 'select', note: u => heldByPhase(u) ? PH.heldFor(phaseOf(u).name) : '', editable: () => canStatus, options: () => STAT.map(s => ({ value: s, label: D.stOne[s], disabled: !can(user, 'status:' + s) })), w: '11rem' },
    { key: 'area', label: U.area, unit: T.m2, type: 'num', nofilter: true, editable: () => canArea, w: '10rem' },
    { key: 'w', label: U.w, unit: U.m, type: 'num', get: u => u.dims[0], nofilter: true, editable: () => canArea, w: '9rem' },
    { key: 'l', label: U.l, unit: U.m, type: 'num', get: u => u.dims[1], nofilter: true, editable: () => canArea, w: '9rem' },
    { key: 'price', label: U.price, unit: currencyWord(db.project.currency, getLang() === 'en' ? 'en' : 'ar'), type: 'ro', get: u => nf(listPriceOf(u)), sort: u => listPriceOf(u), nofilter: true, w: '13rem' },
    { key: 'sale', label: U.sale, type: 'node', sort: u => u.sale?.value || 0, ftext: u => u.status === 'sold' && u.sale ? saleText(u.sale) : '', nofilter: true, w: '20rem', render: u => u.status !== 'sold' ? h('span.dim.dempty', {}, '—') : u.sale ? h('div.salecell', {}, h('span', {}, saleText(u.sale)), can(user, 'status:sold') ? h('button.pill.sm', { onclick: () => saleDlg(user, u, u.sale).then(sl => { const r = commit(u, { sale: sl }); r.err ? toast(errMsg(r.err), true) : toast(D.saved); redraw?.(); }) }, U.saleEdit) : null) : h('span', {}, U.saleNone, can(user, 'status:sold') ? h('button.pill.sm', { onclick: () => saleDlg(user, u, null).then(sl => { const r = commit(u, { sale: sl }); r.err ? toast(errMsg(r.err), true) : toast(D.saved); redraw?.(); }) }, U.saleAdd) : null) },
    { key: 'phase', label: PH.col, type: 'select', get: u => phaseOf(u)?.id || '', editable: () => canPhase, options: () => [{ value: '', label: PH.noPhase }, ...db.project.phases.map(p => ({ value: p.id, label: p.name }))], w: '12rem' },
    { key: 'loc', label: U.pos, type: 'select', get: u => u.loc || '', editable: () => admin, options: () => [{ value: '', label: U.noLoc, disabled: true }, ...db.project.locations.map(l => ({ value: l.id, label: l[getLang()] || l.ar }))], w: '10rem' },
    { key: 'acts', label: U.acts, type: 'node', sort: u => u.acts.join(), fopts: () => ACTS.map(a => ({ value: a, label: T.actNames[a] })), fmatch: (u, f) => u.acts.includes(f), ftext: u => u.acts.map(a => T.actNames[a]).join(' '), render: u => { const txt = u.acts.map(a => T.actNames[a]).join('، ') || '—'; return admin ? h('button.pill', { onclick: () => formDlg(`${u.code} · ${U.pickActs}`, [{ key: 'a', label: '', type: 'checks', value: u.acts, options: ACTS.map(a => ({ value: a, label: T.actNames[a] })) }], v => { if (!v.a.length) return D.errors.numBad; const r = updateUnit(user, u.code, { acts: v.a }); if (r.err) return errMsg(r.err); toast(D.saved); }, { okLabel: D.save }) }, txt) : h('span.ro', {}, txt); }, w: '16rem' }
  ];
  const onEdit = (u, c, v) => {
    if (c.key === 'status') { if (v === u.status) return; const base = u.rev; return ask(U.confirmTitle, U.confirmStatus(u.code, D.stOne[u.status], D.stOne[v])).then(yes => { if (!yes) return; if (['reserved', 'sold'].includes(v)) { unitToClient(user, u, v); return; } const r = commit(u, { status: v }, base); return r.err ? r : undefined; }); }
    if (c.key === 'area') { if (!(v > 0)) return { err: 'numBad' }; if (v === u.area) return; const base = u.rev; return ask(U.confirmTitle, U.confirmArea(u.code, u.area, v)).then(yes => { if (!yes) return; const r = commit(u, { area: v }, base); return r.err ? r : undefined; }); }
    if (c.key === 'w') return commit(u, { dims: [v, u.dims[1]] }); if (c.key === 'l') return commit(u, { dims: [u.dims[0], v] });
    if (c.key === 'loc') return commit(u, { loc: v });
    if (c.key === 'phase') return commit(u, { phase: v });
    return commit(u, { [c.key]: v });
  };
  const tbl = dtable({ cols, rows: () => Object.values(db.units), searchKeys: ['code'], searchPh: U.searchUnits, onEdit, count: U.cnt });
  const locBtn = manageLocationsBtn(user, redraw);
  const warn = admin && unitsIncomplete() ? h('div.warnline', {}, getLang() === 'en' ? 'Units missing a position or a price' : 'وحدات ينقصها الموقع أو السعر', alertDot('units', user)) : null;
  return h('div.ued', {}, pageHead(D.tabs.units, null, locBtn), warn, tbl);
}
