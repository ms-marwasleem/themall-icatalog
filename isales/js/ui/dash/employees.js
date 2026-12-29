import { h } from '../dom.js';
import { db, addUser, updateUser, deleteUser, adminResetPassword, isAdmin, isSuper } from '../../data/db.js';
import { dt, errMsg } from './dt.js';
import { dtable } from './table.js';
import { formDlg, confirmDlg, notice, toast } from '../dialog.js';
import { X } from './strings.js';
import { api } from '../../sync.js';

const STAT = ['available', 'reserved', 'sold'];
const genPw = () => 'Tm' + Math.floor(1000 + Math.random() * 9000) + 'x';
/** Employees: a searchable table whose cells are edited in place. Admin only. */
function employeesTable({ user }) {
  const D = dt(), E = D.emp;
  // the system admin also sees the demo accounts (kept in the separate demo copy, reset hourly); shown read-only
  let demo = [], tbl;
  if (isSuper(user)) api('/test', undefined, 'GET').then(r => { if (r.users) { demo = r.users.map(u => ({ ...u, demo: true, active: true, email: '', perms: { statuses: [], maxDiscountPct: 0 } })); tbl?.refresh(); } });
  const act = (id, patch) => { const r = updateUser(user, id, patch); return r; };
  const permsDlg = u => formDlg(E.permsOf(u.name), [
    { key: 'statuses', label: E.statuses, type: 'checks', value: u.perms.statuses, options: STAT.map(s => ({ value: s, label: D.stOne[s] })) },
    { key: 'flags', label: D.tabs.units, type: 'checks', value: [u.perms.editArea && 'area', u.perms.editPrice && 'price', u.perms.managePlans && 'plans', u.perms.customPlan && 'custom', u.perms.viewClients && 'clients', u.perms.managePhases && 'phases'].filter(Boolean),
      options: [{ value: 'area', label: E.pArea }, { value: 'price', label: E.pPrice }, { value: 'plans', label: E.pPlans }, { value: 'custom', label: E.pCustom }, { value: 'clients', label: X().emp.pClients }, { value: 'phases', label: E.pPhases }] },
    { key: 'disc', label: E.pDisc, type: 'number', value: u.perms.maxDiscountPct }
  ], v => { const r = act(u.id, { perms: { statuses: v.statuses, editArea: v.flags.includes('area'), editPrice: v.flags.includes('price'), managePlans: v.flags.includes('plans'), customPlan: v.flags.includes('custom'), viewClients: v.flags.includes('clients'), managePhases: v.flags.includes('phases'), maxDiscountPct: v.disc || 0 } }); if (r.err) return errMsg(r.err); toast(D.saved); }, { okLabel: D.save });
  const cols = [
    { key: 'name', label: E.name, type: 'text', editable: u => !u.demo, w: '14rem' },
    { key: 'username', label: E.username, type: 'text', editable: u => !u.demo, w: '13rem' },
    { key: 'email', label: E.email, type: 'text', editable: u => !u.demo, ph: E.noEmail, w: '17rem' },
    { key: 'role', label: E.role, type: 'select', get: u => u.demo ? D.role[u.role] : u.role, editable: u => !u.demo, options: () => ['admin', 'manager', 'rep'].map(r => ({ value: r, label: D.role[r] })), w: '13rem' },
    { key: 'active', label: E.active, type: 'select', get: u => u.demo ? E.on : u.active ? '1' : '0', sort: u => +u.active, editable: u => !u.demo, options: () => [{ value: '1', label: E.on }, { value: '0', label: E.off }], w: '10rem' },
    { key: 'disc', label: E.maxDisc, type: 'num', get: u => u.perms.maxDiscountPct, editable: u => !u.demo && !isAdmin(u), w: '10rem' },
    { key: 'perms', label: E.perms, type: 'node', render: u => u.demo ? h('span.sub', {}, '—') : isAdmin(u) ? h('span.sub', {}, E.allPerms) : h('button.pill', { onclick: () => permsDlg(u) }, `${u.perms.statuses.length ? u.perms.statuses.map(s => D.stOne[s]).join('/') : D.none}${u.perms.editArea ? ' · ' + E.pArea.split(' ')[1] : ''} …`), w: '16rem' },
    { key: 'actions', label: E.actions, type: 'node', render: u => u.demo ? h('div.acts', {}, h('button.pill', { onclick: () => formDlg(E.demoPwTitle(u.name), [{ key: 'pw', label: E.tempPw, type: 'text', value: '', dir: 'ltr', hint: E.demoPwHint }], async v => { if (String(v.pw || '').length < 4) return errMsg('pwShort'); const r = await api('/test/pw', { uid: u.id, password: v.pw }); if (r.err) return errMsg(r.err); toast(D.saved); }, { okLabel: D.save }) }, E.changePw),
      h('button.pill.danger', { onclick: () => confirmDlg(E.delTitle, E.demoDelMsg(u.name), async () => { const r = await api('/test/del', { uid: u.id }); if (r.err) return toast(errMsg(r.err), true); demo = demo.filter(x => x.id !== u.id); tbl.refresh(); toast(D.saved); }) }, E.del)) : h('div.acts', {},
      h('button.pill', { onclick: () => confirmDlg(E.resetTitle, E.resetMsg(u.name), () => { const r = adminResetPassword(user, u.id); r.err ? toast(errMsg(r.err), true) : notice(E.tempTitle, E.tempMsg(u.name, r.temp)); }) }, E.reset),
      u.id === user.id ? null : h('button.pill.danger', { onclick: () => confirmDlg(E.delTitle, E.delMsg(u.name), () => { const r = deleteUser(user, u.id); r.err ? toast(errMsg(r.err), true) : toast(D.saved); }) }, E.del)), w: '16rem' }
  ];
  const onEdit = (u, c, v) => {
    const patch = c.key === 'disc' ? { perms: { maxDiscountPct: v } } : c.key === 'active' ? { active: v === '1' } : { [c.key]: v };
    return act(u.id, patch);
  };
  const addBtn = h('button.btn.primary.sm', { onclick: () => formDlg(E.newTitle, [
    { key: 'name', label: E.name }, { key: 'username', label: E.username, dir: 'ltr' }, { key: 'email', label: E.email, hint: E.emailHint, dir: 'ltr' },
    { key: 'role', label: E.role, type: 'select', value: 'rep', options: ['rep', 'manager', 'admin'].map(r => ({ value: r, label: D.role[r] })) },
    { key: 'password', label: E.tempPw, hint: E.tempPwHint, value: genPw(), dir: 'ltr' }
  ], v => { const r = addUser(user, v); if (r.err) return errMsg(r.err); toast(E.created); }, { okLabel: D.add }) }, '+ ' + E.add);
  return tbl = dtable({ cols, rows: () => [...db.users.filter(u => !u.superAdmin), ...demo], stickyLast: true, searchKeys: ['name', 'username', 'email'], searchPh: D.searchEmp, onEdit, toolbar: addBtn, count: E.count });
}

import { conflictsBlock } from './approvals.js';
import { auditPanes } from './audit.js';
let sub = 'list';
/** Employees tab: the employees table (admin), each employee's activity, and the movement log. Managers see the two logs of their reps. */
export function employees({ user, redraw }) {
  const D = dt(), admin = isAdmin(user), subs = [...(admin ? ['list'] : []), 'moves'];
  if (!subs.includes(sub)) sub = subs[0];
  const lab = { list: D.tabs.employees, moves: D.au.log };
  const bar = h('div.ctabs', {}, ...subs.map(k => h('button.pill' + (sub === k ? '.on' : ''), { onclick: () => { sub = k; redraw(); } }, lab[k])));
  let body;
  if (sub === 'list') body = employeesTable({ user });
  else { const p = auditPanes({ user, redraw }); body = h('div', {}, p.chips, p.moves); }
  return h('div.cpage', {}, conflictsBlock(user), bar, body);
}
