import { h } from '../dom.js';
import { db, requestDiscount, decideDiscount, canDecideDiscount, resolveConflict, canResolveConflict, isAdmin } from '../../data/db.js';
import { dt, errMsg } from './dt.js';
import { formDlg, toast } from '../dialog.js';
import { t } from '../../i18n.js';

/** How many open items this user can act on (badge on the tab). */
export const pendingFor = user => db.discounts.filter(d => d.state === 'pending' && canDecideDiscount(user, d)).length + db.conflicts.filter(c => c.state === 'open' && canResolveConflict(user, c)).length;
const when = at => new Date(at).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const fv = (D, k, v) => k === 'status' ? D.stOne[v] : k === 'dims' ? v.join('×') : k === 'loc' ? (db.project.locations.find(l => l.id === v)?.ar || '—') : Array.isArray(v) ? v.join(',') : String(v);
/** Discount requests (approve/reject) and edit conflicts (first change wins, the second goes up the hierarchy). */
export function approvals({ user }) {
  const D = dt(), A = D.ap, T = t(), mine = !isAdmin(user) && user.role === 'rep';
  const dis = db.discounts.filter(d => isAdmin(user) || d.by === user.id || (user.role === 'manager' && d.byRole === 'rep'));
  const cons = db.conflicts.filter(c => isAdmin(user) || c.by === user.id || canResolveConflict(user, c));
  const badge = s => h('span.pill.sm.ap-' + s, {}, A.state[s]);
  const newReq = () => { const avail = Object.values(db.units).filter(u => u.status === 'available'); if (!avail.length) return toast(A.noUnits, true);
    formDlg(A.newTitle, [{ type: 'info', value: A.myLimit(user.perms.maxDiscountPct), noFocus: true }, { key: 'code', label: A.unit, type: 'select', options: avail.map(u => ({ value: u.code, label: `${u.code} · ${T.floorNames[u.floor]}` })) },
      { key: 'pct', label: A.pct, type: 'number' }, { key: 'note', label: A.note, type: 'area' }],
      v => { const r = requestDiscount(user, { code: v.code, pct: v.pct, note: v.note }); if (r.err) return errMsg(r.err); toast(r.discount.auto ? A.sentAuto : A.sentPending); }, { okLabel: D.ok, note: A.hint }); };
  const dRow = d => h('div.apr', {}, h('div.ah', {}, h('b.num', {}, d.code), h('b.num.big', {}, d.pct + '%'), badge(d.state), h('span.sub', {}, `${A.by}: ${d.byName} · ${when(d.at)}`)),
    d.note ? h('div.sub', {}, d.note) : null, d.auto ? h('div.sub.dim', {}, A.auto) : d.decidedByName ? h('div.sub.dim', {}, `${d.decidedByName} · ${when(d.decidedAt)}`) : null,
    d.state === 'pending' && canDecideDiscount(user, d) ? h('div.acts', {}, h('button.btn.primary.sm', { onclick: () => { const r = decideDiscount(user, d.id, true); r.err ? toast(errMsg(r.err), true) : toast(D.saved); } }, A.approve), h('button.btn.sm', { onclick: () => decideDiscount(user, d.id, false) }, A.reject)) : null);
  const cRow = c => { const u = db.units[c.code];
    return h('div.apr', {}, h('div.ah', {}, h('b.num', {}, c.code), badge(c.state), h('span.sub', {}, `${A.by}: ${c.byName} · ${when(c.at)}`)),
      h('div.sub', {}, `${A.youTried}: ` + Object.entries(c.patch).map(([k, v]) => `${D.un[k === 'dims' ? 'w' : k] || k} → ${fv(D, k, v)}`).join(' · ')),
      h('div.sub.dim', {}, `${A.currentIs}: ` + Object.keys(c.patch).map(k => fv(D, k, u?.[k])).join(' · ')),
      c.state === 'open' && canResolveConflict(user, c) ? h('div.acts', {}, h('button.btn.primary.sm', { onclick: () => { const r = resolveConflict(user, c.id, true); r.err ? toast(errMsg(r.err), true) : toast(D.saved); } }, A.apply), h('button.btn.sm', { onclick: () => resolveConflict(user, c.id, false) }, A.dismiss)) : null); };
  return h('div.apprs', {}, h('div.dt-bar', {}, h('span.sub', {}, A.hint), h('button.btn.primary.sm', { onclick: newReq }, '+ ' + A.req)),
    h('h4', {}, A.discounts), dis.length ? dis.slice(0, 60).map(dRow) : h('div.sub.dim', {}, A.none),
    h('h4', {}, A.conflicts), cons.length ? cons.slice(0, 40).map(cRow) : h('div.sub.dim', {}, A.none));
}
