import { h } from '../dom.js';
import { db, isAdmin } from '../../data/db.js';
import { dt } from './dt.js';
import { dtable } from './table.js';

const fmt = v => v == null ? '—' : Array.isArray(v) ? v.join('×') : typeof v === 'object' ? JSON.stringify(v) : String(v);
const detail = a => { const d = a.detail; if (!d) return ''; if (d.from && d.to && typeof d.from === 'object' && !Array.isArray(d.from)) return Object.keys(d.to).filter(k => k !== 'password').map(k => `${k}: ${fmt(d.from[k])} → ${fmt(d.to[k])}`).join(' · '); if (d.pct != null) return d.pct + '%'; if (d.role) return d.role; return ''; };
/** Read-only log of every change (who, what, when, from → to). Managers see their reps' activity too. */
export function auditPage({ user }) {
  const D = dt(), A = D.au;
  const rows = () => db.audit.filter(a => isAdmin(user) || a.by === user.id || db.users.find(u => u.id === a.by)?.role === 'rep');
  const cols = [
    { key: 'at', label: A.time, type: 'ro', get: a => new Date(a.at).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }), sort: a => a.at, w: '14rem' },
    { key: 'byName', label: A.who, type: 'ro', w: '11rem' },
    { key: 'action', label: A.action, type: 'ro', get: a => A.acts[a.action] || a.action, w: '14rem' },
    { key: 'target', label: A.target, type: 'ro', w: '11rem' },
    { key: 'detail', label: A.detail, type: 'ro', get: detail, w: '30rem' }
  ];
  return dtable({ cols, rows, searchKeys: ['byName', 'target', a => A.acts[a.action], detail], searchPh: D.search, onEdit: () => {} , count: n => String(n) });
}
