import { takePreset, onTabReset } from './dashnav.js';
import { pageHead } from './layout.js';
import { rowActions } from './actionmenu.js';
import { h } from '../dom.js';
import { toggle } from './toggle.js';
import { db, addUser, updateUser, deleteUser, adminResetPassword, addTitle, updateTitle, deleteTitle, deleteBuiltinJob, isAdmin, isSuper } from '../../data/db.js';
import { dt, errMsg, jobName } from './dt.js';
import { dtable } from './table.js';
import { formDlg, confirmDlg, notice, toast, ask } from '../dialog.js';
import { X } from './strings.js';
import { api } from '../../sync.js';
import { PERM_GROUPS, effPerms, jobChoices, jobPerms, outranks, rankOf, TITLE_LEVELS } from '../../core/permissions.js';

const STAT = ['available', 'reserved', 'sold'];
const genPw = () => 'Tm' + Math.floor(1000 + Math.random() * 9000) + 'x';
/** The permission fields of the permissions dialog / add form. Someone who is not the admin sees only the permissions he holds himself (he cannot grant more). */
function permFields(actor, pe, D, E) {
  const a = effPerms(actor), all = actor.role === 'admin', fields = [];
  const sts = STAT.filter(s => all || a.statuses.includes(s));
  if (sts.length) fields.push({ key: 'statuses', label: E.pgTitle.units + ' · ' + E.statuses, type: 'checks', value: pe.statuses, options: sts.map(s => ({ value: s, label: D.stOne[s] })) });
  for (const g of PERM_GROUPS) { const ks = g.keys.filter(k => all || a[k]); if (ks.length) fields.push({ key: 'g_' + g.id, label: E.pgTitle[g.id], type: 'checks', value: ks.filter(k => pe[k]), options: ks.map(k => ({ value: k, label: E.pk[k] })) }); }
  if (all || a.maxDiscountPct > 0) fields.push({ key: 'disc', label: E.pDisc, type: 'number', value: pe.maxDiscountPct });
  return fields;
}
/** The permissions a form means: what it shows replaces what `base` had; permissions the form could not show stay as they were. */
function readPerms(actor, base, v) {
  const a = effPerms(actor), all = actor.role === 'admin', perms = { ...base, statuses: [...(base.statuses || [])] };
  if (v.statuses) perms.statuses = [...perms.statuses.filter(s => !all && !a.statuses.includes(s)), ...v.statuses];
  for (const g of PERM_GROUPS) if (v['g_' + g.id]) for (const k of g.keys) if (all || a[k]) perms[k] = v['g_' + g.id].includes(k);
  if ('disc' in v) perms.maxDiscountPct = Math.max(0, Math.min(all ? 100 : a.maxDiscountPct, v.disc || 0)); return perms;
}
/** Employees: a searchable table whose cells are edited in place. Admin only. */
function employeesTable({ user }) {
  const D = dt(), E = D.emp;
  // the system admin also sees the demo accounts (kept in the separate demo copy, reset hourly); shown read-only
  let demo = [], tbl;
  if (isSuper(user)) api('/test', undefined, 'GET').then(r => { if (r.users) { demo = r.users.map(u => ({ ...u, demo: true, active: true, email: '', perms: { statuses: [], maxDiscountPct: 0 } })); tbl?.refresh(); } });
  const act = (id, patch) => { const r = updateUser(user, id, patch); return r; };
  const mine = u => !u.demo && outranks(user, u, db.titles); // an account of a lower level than the signed-in user: the only ones he may edit
  const permsDlg = u => formDlg(E.permsOf(u.name), permFields(user, effPerms(u), D, E),
    v => { const r = act(u.id, { perms: readPerms(user, effPerms(u), v) }); if (r.err) return errMsg(r.err); toast(D.saved); }, { okLabel: D.save, note: E.permNote });
  const cols = [
    { key: 'name', label: E.name, type: 'text', editable: mine, w: '14rem' },
    { key: 'username', label: E.username, type: 'text', editable: mine, w: '13rem' },
    { key: 'email', label: E.email, type: 'text', editable: mine, ph: E.noEmail, w: '17rem' },
    { key: 'role', label: E.role, type: 'node', get: u => jobName(u, db.titles), sort: u => -rankOf(u, db.titles), fopts: () => [...new Set(db.users.map(u => jobName(u, db.titles)))].map(x => ({ value: x, label: x })), ftext: u => u.demo ? D.role[u.role] : jobName(u, db.titles), w: '15rem',
      render: u => { if (u.demo) return h('span', {}, D.role[u.role]); const cs = mine(u) ? jobChoices(user, db.titles, db.users.filter(x => x.id !== u.id)) : [];
        if (!cs.length) return h('span', {}, jobName(u, db.titles));
        const cur = u.title || u.role; return h('select.dsel.dc', { onchange: e => { const j = cs.find(x => x.id === e.target.value); const r = act(u.id, { role: j.role, title: j.title }); if (r.err) { toast(errMsg(r.err), true); e.target.value = cur; } else toast(D.saved); } },
          [...(cs.some(x => x.id === cur) ? [] : [{ id: cur, label: jobName(u, db.titles) }]), ...cs.map(j => ({ id: j.id, label: jobName(j, db.titles) }))].map(j => h('option', { value: j.id, selected: j.id === cur }, j.label))); } },
    { key: 'active', label: E.active, type: 'node', get: u => u.demo || u.active ? E.on : E.off, sort: u => +u.active, fopts: () => [{ value: '1', label: E.on }, { value: '0', label: E.off }], fval: u => u.demo || u.active ? '1' : '0', w: '10rem',
      render: u => u.demo || !mine(u) ? h('span', {}, u.demo || u.active ? E.on : E.off) : toggle(!!u.active, on => { const r = act(u.id, { active: on }); r.err ? toast(errMsg(r.err), true) : toast(D.saved); tbl.refresh(); }, E.active) },
    { key: 'disc', label: E.maxDisc, type: 'num', get: u => u.perms.maxDiscountPct, editable: u => mine(u) && !isAdmin(u), w: '10rem' },
    { key: 'perms', label: E.perms, type: 'node', render: u => u.demo ? h('span.sub', {}, '—') : isAdmin(u) ? h('span.sub', {}, E.allPerms) : h(mine(u) ? 'button.pill' : 'span.sub', { onclick: mine(u) ? () => permsDlg(u) : null }, `${PERM_GROUPS.flatMap(g => g.keys).filter(k => effPerms(u)[k]).length} / ${PERM_GROUPS.flatMap(g => g.keys).length} · ${u.perms.statuses.length ? u.perms.statuses.map(s => D.stOne[s]).join('/') : D.none} …`), w: '16rem' },
    { key: 'actions', label: E.actions, type: 'node', render: u => u.demo ? rowActions([{ label: E.changePw, onclick: () => formDlg(E.demoPwTitle(u.name), [{ key: 'pw', label: E.tempPw, type: 'text', value: '', dir: 'ltr', hint: E.demoPwHint }], async v => { if (String(v.pw || '').length < 4) return errMsg('pwShort'); const r = await api('/test/pw', { uid: u.id, password: v.pw }); if (r.err) return errMsg(r.err); toast(D.saved); }, { okLabel: D.save }) }],
      { what: u.name, title: E.delTitle, msg: E.demoDelMsg(u.name), run: async () => { const r = await api('/test/del', { uid: u.id }); if (r.err) return toast(errMsg(r.err), true); demo = demo.filter(x => x.id !== u.id); tbl.refresh(); toast(D.saved); } }) : !isAdmin(user) || !mine(u) ? h('span.sub', {}, '—') : rowActions([{ label: E.reset, onclick: () => confirmDlg(E.resetTitle, E.resetMsg(u.name), () => { const r = adminResetPassword(user, u.id); r.err ? toast(errMsg(r.err), true) : notice(E.tempTitle, E.tempMsg(u.name, r.temp)); }) }],
      u.id === user.id ? null : { what: u.name, title: E.delTitle, msg: E.delMsg(u.name), run: () => { const r = deleteUser(user, u.id); r.err ? toast(errMsg(r.err), true) : toast(D.saved); } }), w: '20rem' }
  ];
  const onEdit = (u, c, v) => {
    const patch = c.key === 'disc' ? { perms: { maxDiscountPct: v } } : c.key === 'active' ? { active: v === '1' } : { [c.key]: v };
    return act(u.id, patch);
  };
  const addBtn = (() => { const jobs = jobChoices(user, db.titles, db.users); if (!jobs.length) return null; // someone who may not add anyone sees no button
    return h('button.btn.primary.sm', { onclick: () => { const job = id => jobs.find(j => j.id === id), pe0 = jobPerms(user, jobs[jobs.length - 1], db.titles), pf = permFields(user, pe0, D, E);
      const fill = (id, set) => { const pe = jobPerms(user, job(id), db.titles); set('statuses', pe.statuses); for (const g of PERM_GROUPS) set('g_' + g.id, g.keys.filter(k => pe[k])); set('disc', pe.maxDiscountPct); };
      formDlg(E.newTitle, [
        { key: 'name', label: E.name }, { key: 'username', label: E.username, dir: 'ltr' }, { key: 'email', label: E.email, hint: E.emailHint, dir: 'ltr' },
        { key: 'job', label: E.role, type: 'select', value: jobs[jobs.length - 1].id, options: jobs.map(j => ({ value: j.id, label: jobName(j, db.titles) })), onchange: (v, set) => fill(v, set) },
        { key: 'password', label: E.tempPw, hint: E.tempPwHint, value: genPw(), dir: 'ltr' }, ...pf
      ], v => { const j = job(v.job); if (!j) return errMsg('roleDenied'); const r = addUser(user, { name: v.name, username: v.username, email: v.email, role: j.role, title: j.title, password: v.password, perms: readPerms(user, jobPerms(user, j, db.titles), v) }); if (r.err) return errMsg(r.err); toast(E.created); }, { okLabel: D.add, note: E.permNote }); } }, '+ ' + E.add); })();
  tbl = dtable({ cols, rows: () => [...db.users.filter(u => !u.superAdmin), ...demo], stickyLast: true, searchKeys: ['name', 'username', 'email'], searchPh: D.searchEmp, initial: takePreset('employees'), onEdit, toolbar: addBtn, count: E.count });
  return h('div.cpage', {}, pageHead(D.tabs.employees), tbl);
}

import { conflictsBlock } from './approvals.js';
import { auditPanes } from './audit.js';
/** Job titles added by the admin (the built-in four are fixed). Each has a name, a level in the hierarchy and default permissions. */
function titlesTable({ user }) {
  const D = dt(), E = D.emp, T = () => db.titles;
  const lv = Object.fromEntries(TITLE_LEVELS.map(l => [l, E.levels[l]]));
  const defDlg = t => formDlg(E.defPerms + ' · ' + t.name, permFields(user, effPerms({ role: t.level === 'rep' ? 'rep' : 'manager', perms: t.perms }), D, E),
    v => { const r = updateTitle(user, t.id, { perms: readPerms(user, effPerms({ role: t.level === 'rep' ? 'rep' : 'manager', perms: t.perms }), v) }); if (r.err) return errMsg(r.err); toast(D.saved); }, { okLabel: D.save });
  const hid = () => db.project.hiddenJobs || [];
  const builtin = () => [{ id: 'b_admin', key: 'admin', builtin: true, name: D.role.admin, level: 'admin', locked: true }, { id: 'b_gm', key: 'gm', builtin: true, name: D.role.gm, level: 'gm' }, { id: 'b_manager', key: 'manager', builtin: true, name: D.role.manager, level: 'manager' }, { id: 'b_rep', key: 'rep', builtin: true, name: D.role.rep, level: 'rep' }].filter(b => !hid().includes(b.key));
  const countOf = t => !t.builtin ? db.users.filter(u => u.title === t.id).length : t.key === 'admin' ? db.users.filter(u => u.role === 'admin' && !u.superAdmin).length : t.key === 'gm' ? db.users.filter(u => u.title === 'gm').length : db.users.filter(u => u.role === t.key && !u.title).length;
  const viewDlg = t => formDlg(E.viewPerms + ' · ' + t.name, permFields(user, effPerms({ role: t.key === 'rep' ? 'rep' : 'manager', perms: {} }), D, E), null);
  const del = t => { const r = t.builtin ? deleteBuiltinJob(user, t.key) : deleteTitle(user, t.id); r.err ? toast(errMsg(r.err), true) : toast(D.saved); };
  const cols = [
    { key: 'name', label: E.titleName, type: 'text', editable: t => !t.builtin, w: '16rem' },
    { key: 'level', label: E.level, type: 'select', get: t => t.builtin ? ({ admin: E.lvAdmin, gm: E.lvGm, manager: lv.manager, rep: lv.rep })[t.level] : t.level, editable: t => !t.builtin, options: r => r && !r.builtin ? TITLE_LEVELS.map(l => ({ value: l, label: lv[l] })) : [{ value: 'admin', label: E.lvAdmin }, { value: 'gm', label: E.lvGm }, ...TITLE_LEVELS.map(l => ({ value: l, label: lv[l] }))], w: '22rem' },
    { key: 'users', label: D.tabs.employees, type: 'ro', get: countOf, w: '8rem' },
    { key: 'perms', label: E.perms, type: 'node', render: t => t.locked ? h('span.sub', {}, E.allPerms) : t.builtin ? h('button.pill', { onclick: () => viewDlg(t) }, E.viewPerms + ' …') : h('button.pill', { onclick: () => defDlg(t) }, E.defPerms + ' …'), w: '14rem' },
    { key: 'actions', label: E.actions, type: 'node', render: t => t.locked ? null : rowActions([], { what: t.name, title: E.delTitle, msg: E.delJobMsg(t.name, countOf(t)), run: () => del(t) }), w: '8rem' }
  ];
  const addBtn = h('button.btn.primary.sm', { onclick: () => { const pf = permFields(user, effPerms({ role: 'rep', perms: {} }), D, E);
    formDlg(E.newJobTitle, [{ key: 'name', label: E.titleName }, { key: 'level', label: E.level, type: 'select', value: 'rep', options: TITLE_LEVELS.map(l => ({ value: l, label: lv[l] })), onchange: (l, set) => { const pe = effPerms({ role: l === 'rep' ? 'rep' : 'manager', perms: {} }); set('statuses', pe.statuses); for (const g of PERM_GROUPS) set('g_' + g.id, g.keys.filter(k => pe[k])); set('disc', pe.maxDiscountPct); } }, ...pf],
      v => { const r = addTitle(user, { name: v.name, level: v.level, perms: readPerms(user, effPerms({ role: v.level === 'rep' ? 'rep' : 'manager', perms: {} }), v) }); if (r.err) return errMsg(r.err); toast(D.saved); }, { okLabel: D.add, note: E.permNote }); } }, '+ ' + E.addTitle);
  const onEdit = (t, c, v) => updateTitle(user, t.id, { [c.key]: v });
  return h('div', {}, pageHead(E.jobsTab, E.titlesNote, addBtn), dtable({ cols, rows: () => [...builtin(), ...T()], searchKeys: ['name'], searchPh: D.search, onEdit, count: E.titlesCount }));
}

let sub = 'list';
onTabReset(() => { sub = 'list'; });
/** Employees tab: the employees table (admin), each employee's activity, and the movement log. Managers see the two logs of their reps. */
export function employees({ user, redraw }) {
  const D = dt(), admin = isAdmin(user), canList = jobChoices(user, db.titles, db.users).length > 0, subs = [...(canList ? ['list'] : []), ...(admin ? ['titles'] : []), 'moves'];
  if (!subs.includes(sub)) sub = subs[0];
  const lab = { list: D.tabs.employees, titles: D.emp.jobsTab, moves: D.au.log };
  const bar = h('div.ctabs', {}, ...subs.map(k => h('button.pill' + (sub === k ? '.on' : ''), { onclick: () => { sub = k; redraw(); } }, lab[k])));
  let body;
  if (sub === 'list') body = employeesTable({ user });
  else if (sub === 'titles') body = titlesTable({ user });
  else { const p = auditPanes({ user, redraw }); body = h('div', {}, p.chips, p.moves); }
  return h('div.cpage', {}, conflictsBlock(user), bar, body);
}
