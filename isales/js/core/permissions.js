export const canSetStatus = (user, status) => user.perms.statuses.includes(status);
export const allowedStatuses = user => user.perms.statuses;

/** Employee permissions the admin grants one by one. Groups only organise the permissions dialog; every key is a boolean (plus statuses[] and maxDiscountPct). */
export const PERM_GROUPS = [
  { id: 'units', keys: ['editArea', 'managePhases'] },
  { id: 'prices', keys: ['editPrice', 'managePlans', 'customPlan'] },
  { id: 'stats', keys: ['viewOverview', 'viewReports', 'viewTeamStats', 'exportData'] },
  { id: 'crm', keys: ['sendToClient', 'viewTeamQuotes', 'viewClients', 'transferClients', 'deleteClients', 'importClients', 'viewCatalog'] }
];
export const PERM_KEYS = PERM_GROUPS.flatMap(g => g.keys);
const ON = Object.fromEntries(PERM_KEYS.map(k => [k, true]));
/** Defaults by role, used for any permission an account does not have stored yet (so nobody loses what they already could do). */
const DEF = {
  rep: { statuses: [], maxDiscountPct: 0, ...ON, viewOverview: false, viewTeamStats: false, viewTeamQuotes: false, viewClients: false, deleteClients: false, importClients: false, viewCatalog: false, editArea: false, managePhases: false, editPrice: false, managePlans: false, customPlan: false },
  manager: { statuses: [], maxDiscountPct: 0, ...ON, editArea: false, managePhases: false, editPrice: false, managePlans: false, customPlan: false }
};
/** The permissions an account really has: admin = everything; others = role defaults overridden by what is stored. */
export function effPerms(u) {
  if (u?.role === 'admin') return { ...u.perms, statuses: ['available', 'reserved', 'sold'], ...ON, editArea: true, editPrice: true, managePlans: true, customPlan: true, managePhases: true, maxDiscountPct: 100, v: 2 };
  const p = u?.perms || {}, o = { ...(DEF[u?.role] || DEF.rep), ...p };
  if (u?.role === 'manager' && !p.v) o.viewClients = true; // before v2, a manager always saw every client
  o.v = 2; return o;
}
export const perm = (u, k) => !!u && (u.role === 'admin' || effPerms(u)[k] === true);

/* ---------------- job hierarchy (mirrored on the server in worker/hierarchy.js, which is what really enforces it) ----------------
   hidden super admin > project admin (role 'admin') > general manager (title 'gm') > custom titles at their level > sales manager > sales rep */
const RANK = { rep: 10, manager: 20, admin: 40 }, LEVEL = { rep: 10, manager: 20, upper: 30 }, GM = 35;
export const GM_ID = 'gm', TITLE_LEVELS = ['upper', 'manager', 'rep'];
/** The base role an account of a title level really has (what the rest of the tool sees). */
export const levelRole = l => l === 'rep' ? 'rep' : 'manager';
export const rankOf = (u, titles = []) => { if (u?.superAdmin === true) return 50; if (u?.title === GM_ID && u.role === 'manager') return GM; const t = u?.title && titles.find(x => x.id === u.title); return t ? LEVEL[t.level] || 0 : RANK[u?.role] || 0; };
/** May `actor` add or edit an account of this role / title? Never the actor's own level or above. */
export const outranks = (actor, target, titles = []) => rankOf(actor, titles) > rankOf(target, titles);
/** The jobs `actor` may give, highest first: [{ id, role, title, rank, name? }]. «admin» is offered to the hidden super admin only, the general manager only while the post is empty. */
/** Built-in jobs (gm / manager / rep) the project admin has deleted: not offered any more, and shown as «no job title» on the accounts that still have that base role. Set by db.js. */
export const jobsState = { hidden: [] };
export function jobChoices(actor, titles = [], users = []) {
  const ar = rankOf(actor, titles), all = [
    { id: 'admin', role: 'admin', rank: RANK.admin }, { id: GM_ID, role: 'manager', title: GM_ID, rank: GM },
    ...titles.map(t => ({ id: t.id, role: levelRole(t.level), title: t.id, rank: LEVEL[t.level], name: t.name })),
    { id: 'manager', role: 'manager', rank: RANK.manager }, { id: 'rep', role: 'rep', rank: RANK.rep }];
  return all.filter(j => j.rank < ar && !jobsState.hidden.includes(j.id) && !(j.id === GM_ID && users.some(u => u.title === GM_ID))).sort((a, b) => b.rank - a.rank);
}
/** Does `eff` give anything that the actor lacks and `old` did not already have? Only the project admin may give everything. */
export function grantsAbove(actor, old, eff) {
  if (actor?.role === 'admin') return false;
  const a = effPerms(actor);
  for (const k of PERM_KEYS) if (eff[k] === true && old?.[k] !== true && a[k] !== true) return true;
  for (const s of eff.statuses || []) if (!(old?.statuses || []).includes(s) && !(a.statuses || []).includes(s)) return true;
  return (+eff.maxDiscountPct || 0) > Math.max(+old?.maxDiscountPct || 0, +a.maxDiscountPct || 0);
}
/** Default permissions of a job (role defaults, or the title's own), cut down to what `actor` may give. */
export function jobPerms(actor, job, titles = []) {
  const t = job.title && job.title !== GM_ID && titles.find(x => x.id === job.title), o = effPerms({ role: job.role, perms: t ? t.perms : {} });
  if (actor?.role === 'admin') return o;
  const a = effPerms(actor); for (const k of PERM_KEYS) if (!a[k]) o[k] = false;
  o.statuses = (o.statuses || []).filter(s => a.statuses.includes(s)); o.maxDiscountPct = Math.min(+o.maxDiscountPct || 0, a.maxDiscountPct || 0); return o;
}
