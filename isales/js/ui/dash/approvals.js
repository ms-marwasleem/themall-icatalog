import { h } from '../dom.js';
import { db, resolveConflict, canResolveConflict, conflictsFor, isAdmin } from '../../data/db.js';
import { dt, errMsg } from './dt.js';
import { toast } from '../dialog.js';

/** Open edit conflicts this user can decide (shown on the log tab and the overview). */
export const pendingFor = user => conflictsFor(user).length;
const when = at => new Date(at).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const fv = (k, v) => k === 'status' ? dt().stOne[v] : k === 'dims' ? v.join('×') : k === 'loc' ? (db.project.locations.find(l => l.id === v)?.ar || '—') : Array.isArray(v) ? v.join(',') : String(v);
/** Edit conflicts: first change wins, the second goes up the hierarchy (admin > manager > rep). Discount requests do not exist: only the per-employee max discount %. */
export function conflictsBlock(user) {
  const D = dt(), A = D.ap;
  const cons = db.conflicts.filter(c => isAdmin(user) || c.by === user.id || canResolveConflict(user, c));
  if (!cons.length) return null;
  const cRow = c => { const u = db.units[c.code];
    return h('div.apr', {}, h('div.ah', {}, h('b.num', {}, c.code), h('span.pill.sm.ap-' + c.state, {}, A.state[c.state]), h('span.sub', {}, `${A.by}: ${c.byName} · ${when(c.at)}`)),
      h('div.sub', {}, `${A.youTried}: ` + Object.entries(c.patch).map(([k, v]) => `${D.un[k === 'dims' ? 'w' : k] || k} → ${fv(k, v)}`).join(' · ')),
      h('div.sub.dim', {}, `${A.currentIs}: ` + Object.keys(c.patch).map(k => fv(k, u?.[k])).join(' · ')),
      c.state === 'open' && canResolveConflict(user, c) ? h('div.acts', {}, h('button.btn.primary.sm', { onclick: () => { const r = resolveConflict(user, c.id, true); r.err ? toast(errMsg(r.err), true) : toast(D.saved); } }, A.apply), h('button.btn.sm', { onclick: () => resolveConflict(user, c.id, false) }, A.dismiss)) : null); };
  return h('div.apprs', {}, h('h4', {}, A.conflicts), h('div.sub.dim', {}, A.hint), cons.slice(0, 30).map(cRow));
}
