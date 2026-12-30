// Job hierarchy rules enforced by the server (worker/hierarchy.js + authorize). Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { usersErr, titlesErr, rankOf } from '../worker/hierarchy.js';
import { authorize } from '../worker/index.js';

const U = (id, role, extra = {}) => ({ id, username: id, name: id, email: id + '@x.com', role, active: true, perms: {}, createdAt: 1, ...extra });
const sup = U('s', 'admin', { superAdmin: true }), adm = U('a', 'admin'), gm = U('g', 'manager', { title: 'gm' }), mgr = U('m', 'manager'), rep = U('r', 'rep');
const base = [sup, adm, gm, mgr, rep];
const titles = [{ id: 'acc', name: 'محاسب', level: 'rep', perms: {} }, { id: 'ops', name: 'مسؤول عمليات', level: 'upper', perms: {} }];
const add = (actor, nu, users = base, t = titles) => usersErr(actor, users, [...users, nu], t);
const edit = (actor, id, patch, users = base) => usersErr(actor, users, users.map(u => u.id === id ? { ...u, ...patch } : u), titles);

test('ranks: super > admin > general manager > custom upper > manager > rep', () => {
  const r = [sup, adm, gm, U('x', 'manager', { title: 'ops' }), mgr, rep].map(u => rankOf(u, titles));
  assert.deepEqual([...r].sort((a, b) => b - a), r); assert.equal(new Set(r).size, 6);
});
test('only the super admin creates a project admin; nobody else, never offered', () => {
  assert.equal(add(sup, U('a2', 'admin')), null);
  assert.equal(add(adm, U('a2', 'admin')), 'adminDenied');
  assert.equal(add(gm, U('a2', 'admin')), 'adminDenied');
  assert.equal(edit(adm, 'm', { role: 'admin' }), 'adminDenied');
});
test('exactly one general manager; the project admin adds it', () => {
  const noGm = base.filter(u => u.id !== 'g');
  assert.equal(add(adm, U('g2', 'manager', { title: 'gm' }), noGm), null);
  assert.equal(add(adm, U('g2', 'manager', { title: 'gm' })), 'gmOnce');
  assert.equal(edit(adm, 'm', { title: 'gm' }), 'gmOnce');
  assert.equal(add(gm, U('g2', 'manager', { title: 'gm' }), noGm.concat(gm)), 'roleDenied');
  assert.equal(add(mgr, U('g2', 'manager', { title: 'gm' }), noGm), 'roleDenied');
});
test('everyone adds only below their own level', () => {
  assert.equal(add(adm, U('n', 'manager')), null);
  assert.equal(add(gm, U('n', 'manager')), null); assert.equal(add(gm, U('n', 'rep')), null);
  assert.equal(add(mgr, U('n', 'rep')), null);
  assert.equal(add(mgr, U('n', 'manager')), 'roleDenied');
  assert.equal(add(rep, U('n', 'rep')), 'roleDenied');
});
test('custom job titles follow their level', () => {
  assert.equal(add(gm, U('n', 'manager', { title: 'ops' })), null);
  assert.equal(add(mgr, U('n', 'manager', { title: 'ops' })), 'roleDenied');
  assert.equal(add(mgr, U('n', 'rep', { title: 'acc' })), null);
  assert.equal(add(rep, U('n', 'rep', { title: 'acc' })), 'roleDenied');
});
test('cannot edit or delete the same level or above; cannot promote above self', () => {
  assert.equal(edit(mgr, 'r', { name: 'z' }), null);
  assert.equal(edit(mgr, 'g', { name: 'z' }), 'levelDenied');
  assert.equal(edit(gm, 'a', { name: 'z' }), 'levelDenied');
  assert.equal(edit(mgr, 'r', { role: 'manager' }), 'roleDenied');
  assert.equal(edit(rep, 'm', { name: 'z' }), 'levelDenied');
  assert.equal(usersErr(mgr, base, base.filter(u => u.id !== 'r'), titles), 'denied'); // only the project admin deletes
  assert.equal(usersErr(adm, base, base.filter(u => u.id !== 'r'), titles), null);
  assert.equal(usersErr(adm, base, base.filter(u => u.id !== 'a' && u.id !== 'm'), titles), 'denied'); // not his own level
});
test('nobody grants a permission they lack', () => {
  const m2 = U('m', 'manager', { perms: { v: 2, editPrice: false } });
  const go = p => usersErr(m2, [m2, rep], [m2, rep, U('n', 'rep', { perms: p })], []);
  assert.equal(go({ editPrice: true }), 'permDenied'); assert.equal(go({ statuses: ['sold'] }), 'permDenied');
  assert.equal(go({ maxDiscountPct: 5 }), 'permDenied'); assert.equal(go({ sendToClient: true }), null);
});
test('titles list validation', () => {
  assert.equal(titlesErr(titles, base), null);
  for (const id of ['rep', 'gm', 'admin']) assert.equal(titlesErr([{ id, name: 'x', level: 'rep', perms: {} }], base), 'badTitle');
  assert.equal(titlesErr([{ id: 'a', name: 'x', level: 'admin', perms: {} }], base), 'badTitle');
  assert.equal(titlesErr([], [U('n', 'rep', { title: 'acc' })]), 'titleInUse');
  assert.equal(titlesErr(titles, [U('n', 'manager', { title: 'acc' })]), 'badTitle');
});
test('authorize: titles are the project admin only; a sales manager adds a rep through a save', async () => {
  const doc = (users, t = []) => ({ users, titles: t, units: {}, project: { phases: [] }, conflicts: [] });
  const cur = doc(base);
  assert.equal(await authorize({}, mgr, cur, doc([...base, U('n', 'rep')])), null);
  assert.equal(await authorize({}, mgr, cur, doc([...base, U('n', 'manager')])), 'roleDenied');
  assert.equal(await authorize({}, gm, cur, doc(base, titles)), 'denied');
  assert.equal(await authorize({}, adm, cur, doc(base, titles)), null);
  assert.equal(await authorize({}, adm, cur, doc([...base, U('a2', 'admin')])), 'adminDenied');
});
