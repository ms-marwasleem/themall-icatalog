// iSALES data layer: the ONE place that owns users, units, plans, project settings, audit log, approvals and conflicts.
// Today it persists to localStorage (and syncs between tabs); every function here maps 1:1 to a future Cloudflare API endpoint,
// so swapping to the server only means re-implementing this file. UI code must never mutate data except through these functions.
import { units as seedUnits } from './themall.units.js';
import { project as seedProject, users as seedUsers } from './themall.project.js';

const KEY = 'isales.db.v2';
const subs = new Set();
const clone = o => JSON.parse(JSON.stringify(o));
const now = () => Date.now();
const uid = p => p + Math.random().toString(36).slice(2, 9);
const num = () => String(Math.floor(100000 + Math.random() * 900000));

/** Live documents. Identity of these objects never changes (reload merges in place) so the UI can hold references. */
export const db = { rev: 0, units: {}, project: {}, users: [], audit: [], discounts: [], conflicts: [], resets: {}, pendingEmail: {} };

const fresh = () => ({ rev: 0, units: Object.fromEntries(Object.entries(clone(seedUnits)).map(([k, u]) => [k, { ...u, rev: 0 }])), project: clone(seedProject), users: clone(seedUsers), audit: [], discounts: [], conflicts: [], resets: {}, pendingEmail: {} });
function fill(dst, src) {
  if (Array.isArray(dst)) { dst.length = 0; dst.push(...src); return; }
  for (const k of Object.keys(dst)) if (!(k in src)) delete dst[k];
  Object.assign(dst, src);
}
function apply(doc) {
  db.rev = doc.rev;
  for (const code of Object.keys(db.units)) if (!doc.units[code]) delete db.units[code];
  for (const [code, u] of Object.entries(doc.units)) { const cur = db.units[code] || (db.units[code] = {}); fill(cur, u); }
  fill(db.project, doc.project);
  const old = new Map(db.users.map(u => [u.id, u]));
  const next = doc.users.map(u => { const cur = old.get(u.id); if (!cur) return u; fill(cur, u); return cur; });
  fill(db.users, next);
  for (const k of ['audit', 'discounts', 'conflicts']) fill(db[k], doc[k]);
  fill(db.resets, doc.resets); fill(db.pendingEmail, doc.pendingEmail);
}
function read() {
  try { const raw = JSON.parse(localStorage.getItem(KEY)); if (!raw || !raw.units) return null;
    const f = fresh(); // tolerate documents written by older builds
    return { ...f, ...raw, units: { ...f.units, ...raw.units }, project: { ...f.project, ...raw.project } };
  } catch (e) { return null; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
apply(read() || fresh());
if (!localStorage.getItem(KEY)) save();
window.addEventListener('storage', e => { if (e.key === KEY) { const d = read(); if (d) { apply(d); notify(); } } }); // live sync between open tabs/devices
function notify() { subs.forEach(f => f(db)); }
export const onChange = fn => (subs.add(fn), () => subs.delete(fn));
const commit = () => { db.rev++; save(); notify(); };
/** Reset the whole demo (admin tool for testing). */
export function resetDemo() { apply(fresh()); commit(); }

/* ---------------- helpers ---------------- */
const ok = (x = {}) => ({ ok: true, ...x });
const err = code => ({ err: code });
export const isAdmin = u => u?.role === 'admin';
export const can = (u, what) => {
  if (!u) return false; if (u.role === 'admin') return true;
  const p = u.perms || {};
  if (what.startsWith('status:')) return (p.statuses || []).includes(what.slice(7));
  return { area: p.editArea, price: p.editPrice, plans: p.managePlans, custom: p.customPlan }[what] === true;
};
export const userById = id => db.users.find(u => u.id === id);
const log = (actor, action, target, detail) => { db.audit.unshift({ id: uid('a'), at: now(), by: actor?.id || null, byName: actor?.name || '—', action, target: target || '', detail: detail || null }); if (db.audit.length > 800) db.audit.length = 800; };
const emailOk = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const normU = s => String(s || '').trim().toLowerCase();
const normE = s => String(s || '').trim().toLowerCase();
const pwOk = p => typeof p === 'string' && p.length >= 6;
export const listPriceOf = u => u.area * u.ppm2;

/* ---------------- auth & accounts ---------------- */
export function login(id, password) {
  const k = normU(id), u = db.users.find(x => x.username === k || (x.email && normE(x.email) === k));
  if (!u || u.password !== password) return err('badLogin');
  if (!u.active) return err('disabled');
  return ok({ user: u, mustChange: !!u.mustChange });
}
/** Change own password: needs the old one. */
export function changePassword(userId, oldPw, newPw) {
  const u = userById(userId); if (!u) return err('nf'); if (u.password !== oldPw) return err('oldWrong'); if (!pwOk(newPw)) return err('pwShort'); if (newPw === oldPw) return err('pwSame');
  u.password = newPw; u.mustChange = false; log(u, 'pw.change', u.username); commit(); return ok();
}
/** Admin sets a temporary password; the user must change it at next sign-in. */
export function adminResetPassword(actor, userId) {
  if (!isAdmin(actor)) return err('denied'); const u = userById(userId); if (!u) return err('nf');
  const temp = 'T' + num() + 'x'; u.password = temp; u.mustChange = true; log(actor, 'pw.reset', u.username); commit(); return ok({ temp });
}
/** Forgot password: a code goes to the user's email (demo returns it so the UI can show it; a server will only email it). */
export function requestPasswordReset(email) {
  const u = db.users.find(x => x.email && normE(x.email) === normE(email));
  if (!u || !u.active) return ok({ sent: true }); // never reveal whether an email exists
  const code = num(); db.resets[u.id] = { code, exp: now() + 15 * 60 * 1000 }; log(u, 'pw.forgot', u.username); commit(); return ok({ sent: true, demoCode: code });
}
export function completePasswordReset(email, code, newPw) {
  const u = db.users.find(x => x.email && normE(x.email) === normE(email)), r = u && db.resets[u.id];
  if (!r || r.code !== String(code).trim() || r.exp < now()) return err('badCode'); if (!pwOk(newPw)) return err('pwShort');
  u.password = newPw; u.mustChange = false; delete db.resets[u.id]; log(u, 'pw.reset.done', u.username); commit(); return ok();
}
const emailTaken = (e, exceptId) => db.users.some(x => x.id !== exceptId && x.email && normE(x.email) === normE(e));
/** Own email change: if an email exists, a confirmation code goes to the EXISTING email first. */
export function requestEmailChange(user, newEmail) {
  const e = normE(newEmail); if (!emailOk(e)) return err('emailBad'); if (emailTaken(e, user.id)) return err('emailTaken');
  if (!user.email) { user.email = e; log(user, 'email.set', user.username, { to: e }); commit(); return ok({ done: true }); }
  const code = num(); db.pendingEmail[user.id] = { email: e, code, exp: now() + 15 * 60 * 1000 }; commit(); return ok({ sentTo: user.email, demoCode: code });
}
export function confirmEmailChange(user, code) {
  const p = db.pendingEmail[user.id]; if (!p || p.code !== String(code).trim() || p.exp < now()) return err('badCode');
  const from = user.email; user.email = p.email; delete db.pendingEmail[user.id]; log(user, 'email.change', user.username, { from, to: p.email }); commit(); return ok();
}
export function updateProfile(user, { name, username }) {
  const patch = {};
  if (name != null) { const n = String(name).trim(); if (!n) return err('nameEmpty'); patch.name = n; }
  if (username != null) { const k = normU(username); if (!/^[a-z0-9._-]{3,}$/.test(k)) return err('userBad'); if (db.users.some(x => x.id !== user.id && x.username === k)) return err('userTaken'); patch.username = k; }
  const from = { name: user.name, username: user.username }; Object.assign(user, patch); log(user, 'profile.update', user.username, { from, to: patch }); commit(); return ok();
}

/* ---------------- users (admin) ---------------- */
export function addUser(actor, { name, username, email, role, password }) {
  if (!isAdmin(actor)) return err('denied');
  const un = normU(username), em = normE(email);
  if (!String(name || '').trim()) return err('nameEmpty'); if (!/^[a-z0-9._-]{3,}$/.test(un)) return err('userBad'); if (db.users.some(x => x.username === un)) return err('userTaken');
  if (em && !emailOk(em)) return err('emailBad'); if (em && emailTaken(em)) return err('emailTaken');
  if (role === 'admin' && !em) return err('adminEmail'); if (!pwOk(password)) return err('pwShort');
  const perms = role === 'admin' ? { statuses: ['available', 'reserved', 'sold'], editArea: true, editPrice: true, managePlans: true, customPlan: true, maxDiscountPct: 100 }
    : { statuses: [], editArea: false, editPrice: false, managePlans: false, customPlan: false, maxDiscountPct: 0 };
  const u = { id: uid('u'), username: un, password, name: String(name).trim(), email: em, role, active: true, mustChange: true, perms, createdAt: now() };
  db.users.push(u); log(actor, 'user.add', un, { role }); commit(); return ok({ user: u });
}
const activeAdmins = () => db.users.filter(u => u.role === 'admin' && u.active);
export function updateUser(actor, id, patch) {
  if (!isAdmin(actor)) return err('denied'); const u = userById(id); if (!u) return err('nf');
  const from = {}, to = {};
  const set = (k, v) => { from[k] = u[k]; to[k] = v; u[k] = v; };
  if ('name' in patch) { const n = String(patch.name).trim(); if (!n) return err('nameEmpty'); set('name', n); }
  if ('username' in patch) { const k = normU(patch.username); if (!/^[a-z0-9._-]{3,}$/.test(k)) return err('userBad'); if (db.users.some(x => x.id !== id && x.username === k)) return err('userTaken'); set('username', k); }
  if ('email' in patch) { const e = normE(patch.email); if (e && !emailOk(e)) return err('emailBad'); if (e && emailTaken(e, id)) return err('emailTaken'); if (!e && u.role === 'admin') return err('adminEmail'); set('email', e); }
  if ('role' in patch && patch.role !== u.role) { if (u.role === 'admin' && activeAdmins().length < 2) return err('lastAdmin'); if (patch.role === 'admin' && !u.email) return err('adminEmail'); set('role', patch.role); }
  if ('active' in patch && patch.active !== u.active) { if (!patch.active && (u.id === actor.id || (u.role === 'admin' && activeAdmins().length < 2))) return err('lastAdmin'); set('active', patch.active); }
  if ('perms' in patch) { const p = patch.perms; p.maxDiscountPct = Math.max(0, Math.min(100, +p.maxDiscountPct || 0)); set('perms', { ...u.perms, ...p }); }
  log(actor, 'user.update', u.username, { from, to }); commit(); return ok();
}
export function deleteUser(actor, id) {
  if (!isAdmin(actor)) return err('denied'); const u = userById(id); if (!u) return err('nf');
  if (u.id === actor.id) return err('selfDelete'); if (u.role === 'admin' && activeAdmins().length < 2) return err('lastAdmin');
  db.users.splice(db.users.indexOf(u), 1); delete db.resets[id]; delete db.pendingEmail[id]; log(actor, 'user.delete', u.username); commit(); return ok();
}

/* ---------------- units ---------------- */
const FIELD_PERM = { status: p => `status:${p.status}`, area: () => 'area', dims: () => 'area', ppm2: () => 'price' };
/** Edit one unit. `baseRev` = the revision the editor saw: if someone else changed the unit meanwhile, the first change wins and this one goes to the higher-up (conflicts). */
export function updateUnit(actor, code, patch, baseRev) {
  const u = db.units[code]; if (!u) return err('nf');
  for (const k of Object.keys(patch)) {
    if (k === 'front' || k === 'acts') { if (!isAdmin(actor)) return err('denied'); continue; }
    if (!FIELD_PERM[k]) return err('badField'); if (!can(actor, FIELD_PERM[k](patch))) return err('denied');
  }
  if ('area' in patch && !(patch.area > 0)) return err('numBad'); if ('ppm2' in patch && !(patch.ppm2 > 0)) return err('numBad');
  if ('dims' in patch && !(patch.dims[0] > 0 && patch.dims[1] > 0)) return err('numBad');
  if ('status' in patch && !['available', 'reserved', 'sold'].includes(patch.status)) return err('badField');
  if (baseRev != null && baseRev !== u.rev) {
    db.conflicts.unshift({ id: uid('c'), at: now(), code, by: actor.id, byName: actor.name, byRole: actor.role, patch, from: Object.fromEntries(Object.keys(patch).map(k => [k, u[k]])), state: 'open' });
    log(actor, 'unit.conflict', code, { patch }); commit(); return ok({ conflict: true });
  }
  const from = {}, to = {};
  for (const k of Object.keys(patch)) if (JSON.stringify(u[k]) !== JSON.stringify(patch[k])) { from[k] = u[k]; to[k] = patch[k]; u[k] = patch[k]; }
  if (!Object.keys(to).length) return ok({ same: true });
  u.rev++; u.updatedBy = actor.id; u.updatedAt = now(); log(actor, 'unit.update', code, { from, to }); commit(); return ok();
}
/** Higher-up resolves a conflicting edit: apply it anyway or dismiss it. admin > manager > rep. */
export function canResolveConflict(actor, c) { return isAdmin(actor) || (actor.role === 'manager' && c.byRole === 'rep'); }
export function resolveConflict(actor, id, apply) {
  const c = db.conflicts.find(x => x.id === id); if (!c || c.state !== 'open') return err('nf'); if (!canResolveConflict(actor, c)) return err('denied');
  const u = db.units[c.code];
  if (apply && u) { const from = {}; for (const k of Object.keys(c.patch)) { from[k] = u[k]; u[k] = c.patch[k]; } u.rev++; u.updatedBy = actor.id; u.updatedAt = now(); log(actor, 'unit.update', c.code, { from, to: c.patch, viaConflict: true }); }
  c.state = apply ? 'applied' : 'dismissed'; c.by2 = actor.name; c.at2 = now(); log(actor, apply ? 'conflict.apply' : 'conflict.dismiss', c.code); commit(); return ok();
}

/* ---------------- discount approvals ---------------- */
/** Discount up to the employee's own limit is approved automatically; above it waits for a manager (who has a high enough limit) or the admin. */
export function requestDiscount(actor, { code, pct, note }) {
  const u = db.units[code]; if (!u) return err('nf'); const p = +pct; if (!(p > 0 && p <= 100)) return err('numBad');
  const auto = p <= (actor.perms?.maxDiscountPct || 0) || isAdmin(actor);
  const d = { id: uid('d'), at: now(), code, pct: p, note: String(note || '').trim(), by: actor.id, byName: actor.name, byRole: actor.role, state: auto ? 'approved' : 'pending', auto };
  if (auto) { d.decidedByName = actor.name; d.decidedAt = now(); }
  db.discounts.unshift(d); log(actor, auto ? 'discount.auto' : 'discount.request', code, { pct: p }); commit(); return ok({ discount: d });
}
export function canDecideDiscount(actor, d) { return isAdmin(actor) || (actor.role === 'manager' && d.byRole === 'rep' && d.pct <= (actor.perms?.maxDiscountPct || 0)); }
export function decideDiscount(actor, id, approve) {
  const d = db.discounts.find(x => x.id === id); if (!d || d.state !== 'pending') return err('nf'); if (!canDecideDiscount(actor, d)) return err('aboveLimit');
  d.state = approve ? 'approved' : 'rejected'; d.decidedByName = actor.name; d.decidedAt = now(); log(actor, approve ? 'discount.approve' : 'discount.reject', d.code, { pct: d.pct, by: d.byName }); commit(); return ok();
}

/* ---------------- plans & project settings ---------------- */
const planErr = p => {
  if (p.kind === 'cash') return !(p.discountPct >= 0 && p.discountPct <= 60) ? 'numBad' : null;
  if (!(Number.isInteger(p.years) && p.years >= 1 && p.years <= 30)) return 'numBad';
  if (!(p.down >= 0 && p.down <= 100) || !(p.priceFactor > 0.5 && p.priceFactor < 3)) return 'numBad';
  if (!['monthly', 'quarterly', 'semi'].includes(p.freq)) return 'numBad';
  const pays = (p.payments || []); if (pays.some(x => !String(x.name).trim() || !(x.pct > 0) || (x.mode === 'every' && !(x.count >= 1)))) return 'numBad';
  const extra = pays.reduce((s, x) => s + x.pct * (x.mode === 'every' ? x.count : 1), 0);
  return p.down + extra > 100 ? 'plan100' : null;
};
export const planPayTotalPct = p => (p.payments || []).reduce((s, x) => s + x.pct * (x.mode === 'every' ? x.count : 1), 0);
/** Create or update a registered plan. Cash plans: priceFactor follows the discount. */
export function savePlan(actor, plan) {
  if (!can(actor, 'plans')) return err('denied');
  const p = clone(plan); if (p.kind === 'cash') { p.years = 0; p.priceFactor = Math.round((1 - p.discountPct / 100) * 10000) / 10000; }
  const e = planErr(p); if (e) return err(e);
  const list = db.project.plans, i = list.findIndex(x => x.id === p.id);
  if (i < 0) { p.id = p.id || uid('p'); list.push(p); log(actor, 'plan.add', p.id, { plan: p }); } else { log(actor, 'plan.update', p.id, { from: list[i], to: p }); list[i] = p; }
  commit(); return ok({ plan: p });
}
export function deletePlan(actor, id) {
  if (!can(actor, 'plans')) return err('denied'); const list = db.project.plans; if (list.length < 2) return err('lastPlan');
  const i = list.findIndex(x => x.id === id); if (i < 0) return err('nf'); const [gone] = list.splice(i, 1);
  if (db.project.defaultPlanId === id) db.project.defaultPlanId = (list.find(p => p.kind !== 'cash') || list[0]).id; log(actor, 'plan.delete', id, { plan: gone }); commit(); return ok();
}
export function movePlan(actor, id, dir) {
  if (!can(actor, 'plans')) return err('denied'); const l = db.project.plans, i = l.findIndex(x => x.id === id), j = i + dir; if (i < 0 || j < 0 || j >= l.length) return ok();
  [l[i], l[j]] = [l[j], l[i]]; log(actor, 'plan.move', id); commit(); return ok();
}
export function setDefaultPlan(actor, id) {
  if (!isAdmin(actor)) return err('denied'); if (!db.project.plans.some(p => p.id === id)) return err('nf'); db.project.defaultPlanId = id; log(actor, 'plan.default', id); commit(); return ok();
}
/** Custom-plan pricing parameters (admin only). */
export function saveCustomPlan(actor, cfg) {
  if (!isAdmin(actor)) return err('denied'); const c = clone(cfg);
  const ys = Object.keys(c.yearsFactor).map(Number).sort((a, b) => a - b); if (!ys.length || ys.some(y => !(y >= 1 && y <= 40))) return err('numBad');
  if (c.years.mode === 'list') c.years.list = ys; else { c.years.min = Math.max(1, +c.years.min); c.years.max = +c.years.max; if (!(c.years.max > c.years.min)) return err('numBad'); }
  if (!(c.down.min >= 0 && c.down.max <= 100 && c.down.min < c.down.max && c.down.def >= c.down.min && c.down.def <= c.down.max)) return err('numBad');
  if (!c.frequencies.length || !c.extras.kinds.length) return err('numBad');
  if (!(c.extras.maxPctEach > 0 && c.extras.maxTotalPct > 0 && c.extras.maxPctEach <= 100 && c.extras.maxTotalPct <= 100)) return err('numBad');
  log(actor, 'custom.update', 'customPlan', { from: db.project.customPlan, to: c }); db.project.customPlan = c; commit(); return ok();
}
export function saveProject(actor, patch) {
  if (!isAdmin(actor)) return err('denied'); const p = db.project;
  if ('name' in patch) { if (!String(patch.name).trim()) return err('nameEmpty'); p.name = String(patch.name).trim(); }
  if ('currency' in patch) { if (!patch.currency.ar.trim() || !patch.currency.en.trim()) return err('nameEmpty'); p.currency = { ar: patch.currency.ar.trim(), en: patch.currency.en.trim() }; }
  if ('highlights' in patch) p.highlights = clone(patch.highlights);
  if ('landmarks' in patch) p.landmarks = clone(patch.landmarks);
  log(actor, 'project.update', p.name, { keys: Object.keys(patch) }); commit(); return ok();
}
