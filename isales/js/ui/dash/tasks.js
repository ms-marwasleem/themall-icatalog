import { h } from '../dom.js';
import { alertDot } from './alerts.js';
import { withCount } from '../../core/format.js';
import { frame } from './layout.js';
import { perm } from '../../core/permissions.js';
import { db, isAdmin, userById } from '../../data/db.js';
import { fmtDate, toInputDate, fromInputDate } from '../../core/date.js';
import { dt, errMsg } from './dt.js';
import { X } from './strings.js';
import { formDlg, ask, toast } from '../dialog.js';
import { whatsappUrl } from '../phone.js';
import { tasks, refreshTasks, onTasks, addTask, editTask, doneTask, deleteTask, store, onClients, refresh, isOverdue, editClient } from '../../clients.js';

const DAY = 864e5, endOfDay = ts => { const d = new Date(ts); d.setHours(23, 59, 59, 999); return d.getTime(); };
export const dueFromInput = v => { const t = fromInputDate(v); return t ? endOfDay(t) : null; };
/** New-task dialog (also used from the clients table): the due date defaults to today. `client` pre-selects the client. */
export function taskDlg(user, { client = null, onDone } = {}) {
  const R = X().cr, D = dt(), all = perm(user, 'viewClients') || isAdmin(user) || user.role === 'manager';
  const date = h('input.numin', { type: 'date', value: toInputDate(Date.now()), dir: 'ltr' }), quick = n => h('button.pill.sm', { type: 'button', onclick: () => { date.value = toInputDate(endOfDay(Date.now() + n * DAY)); } }, n === 0 ? R.tToday : n === 1 ? R.tDay : R.tWeek);
  formDlg(R.taskAdd, [
    { key: 'title', label: R.taskTitle, type: 'text', value: client ? R.taskDefault(client.name || client.phone) : '', placeholder: R.taskTitleHint },
    { key: 'd', type: 'info', label: R.taskDue, value: h('div.tdue', {}, date, h('div.tq', {}, quick(0), quick(1), quick(7))) },
    ...(all ? [{ key: 'uid', label: R.taskFor, type: 'select', value: user.id, options: db.users.filter(u => u.active && !u.superAdmin).map(u => ({ value: u.id, label: u.name })) }] : [])],
  v => { const title = v.title.trim(), due = dueFromInput(date.value); if (!title) return D.errors.nameEmpty; if (!due) return D.errors.badField;
    addTask(user, { title, due, cid: client?.id || '', ...(all && v.uid ? { uid: v.uid } : {}) }).then(r => { if (r.err) toast(errMsg(r.err), true); else { toast(R.taskOk); onDone?.(); } }); }, { okLabel: D.add });
}

/** Tasks tab: the employee's daily list (overdue, today, upcoming, recently done) plus the client follow-ups that are due. Managers can look at the whole team. */
export function tasksPage({ user }) {
  const R = X().cr, C = X().cl, D = dt(), team = isAdmin(user) || user.role === 'manager' || perm(user, 'viewClients'); let scope = 'mine';
  const root = h('div.cpage.tpage', {}), nm = id => userById(id)?.name || '—', now = () => Date.now(), today = () => endOfDay(now());
  const row = t => { const late = !t.done && endOfDay(t.due) < now(), c = t.cid ? store.list.find(x => x.id === t.cid) : null, own = t.uid === user.id || team;
    return h('div.trow' + (t.done ? '.done' : '') + (late ? '.late' : ''), {},
      h('button.tchk', { 'aria-label': t.done ? R.taskReopen : R.taskDone, disabled: !own, onclick: () => doneTask(user, t, !t.done).then(r => r.err && toast(errMsg(r.err), true)) }, h('i', {}, t.done ? '✓' : '')),
      h('div.tmain', {}, h('b', {}, t.title), h('small', {}, fmtDate(t.due) + (scope === 'all' ? ' · ' + nm(t.uid) : '') + (t.cname ? ' · ' + t.cname : ''))),
      h('div.acts', {}, t.cphone ? h('a.pill.sm', { href: 'tel:' + t.cphone }, R.tCall) : null, t.cphone ? h('a.pill.sm.wa', { href: whatsappUrl(t.cphone), target: '_blank', rel: 'noopener' }, R.tWa) : null,
        !t.done && own ? h('button.pill.sm', { onclick: () => editTask(user, t, { due: endOfDay(now() + DAY) }) }, R.tDay) : null,
        own ? h('button.pill.sm.danger', { onclick: async () => { if (await ask(R.taskDel, R.taskDelMsg, R.taskDel)) deleteTask(user, t); } }, R.taskDel) : null)); };
  const section = (title, list, cls = '', key = '') => list.length ? h('div.card2.tsec' + cls, {}, h('h4', {}, withCount(title, list.length), key ? alertDot(key, user) : null), ...list.map(row)) : null;
  function draw() {
    const list = tasks.list.filter(t => scope === 'all' || t.uid === user.id), open = list.filter(t => !t.done), eod = today();
    const over = open.filter(t => endOfDay(t.due) < now()), td = open.filter(t => !over.includes(t) && t.due <= eod), soon = open.filter(t => t.due > eod), done = list.filter(t => t.done);
    const fu = store.list.filter(c => isOverdue(c) && (scope === 'all' || c.uid === user.id));
    const fuRow = c => h('div.trow.late', {}, h('div.tmain', {}, h('b', {}, c.name || c.phone), h('small', {}, C.follow + ': ' + fmtDate(c.follow) + (scope === 'all' ? ' · ' + nm(c.uid) : ''))),
      h('div.acts', {}, c.phone ? h('a.pill.sm', { href: 'tel:' + c.phone }, R.tCall) : null, h('button.pill.sm', { onclick: () => editClient(user, c, { follow: endOfDay(now() + DAY) }) }, R.tDay), h('button.pill.sm', { onclick: () => editClient(user, c, { follow: null }) }, C.noFollow)));
    root.replaceChildren(...frame(dt().tabs.tasks, [], [
      h('div.dt-bar.cbar', {}, h('button.btn.primary.sm', { onclick: () => taskDlg(user, { onDone: draw }) }, '+ ' + R.taskAdd), team ? h('select.dsel.sm', { onchange: e => { scope = e.target.value; draw(); } }, h('option', { value: 'mine', selected: scope === 'mine' }, R.tMine), h('option', { value: 'all', selected: scope === 'all' }, R.tAll)) : null),
      ...(open.length || fu.length || done.length ? [section(R.tOver, over, '.late', 'tasksLate'), section(R.tToday, td, '', 'tasksToday'), fu.length ? h('div.card2.tsec.late', {}, h('h4', {}, `${R.tFollow} · ${fu.length}`), ...fu.map(fuRow)) : null, section(R.tSoon, soon), section(R.tDone, done, '.dim')].filter(Boolean) : [h('div.empty', {}, R.tasksEmpty)])], R.tasksIntro));
  }
  draw(); const o1 = onTasks(() => { if (!document.contains(root)) return o1(); const a = document.activeElement; if (root.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return; draw(); }), o2 = onClients(() => { if (!document.contains(root)) return o2(); draw(); });
  refreshTasks(); refresh();
  return root;
}
