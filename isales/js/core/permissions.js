export const canSetStatus = (user, status) => user.perms.statuses.includes(status);
export const allowedStatuses = user => user.perms.statuses;

/** Employee permissions the admin grants one by one. Groups only organise the permissions dialog; every key is a boolean (plus statuses[] and maxDiscountPct). */
export const PERM_GROUPS = [
  { id: 'units', keys: ['editArea', 'managePhases'] },
  { id: 'prices', keys: ['editPrice', 'managePlans', 'customPlan'] },
  { id: 'stats', keys: ['viewOverview', 'viewReports', 'viewTeamStats', 'exportData'] },
  { id: 'crm', keys: ['sendToClient', 'viewTeamQuotes', 'viewClients', 'transferClients', 'deleteClients', 'importClients'] }
];
export const PERM_KEYS = PERM_GROUPS.flatMap(g => g.keys);
const ON = Object.fromEntries(PERM_KEYS.map(k => [k, true]));
/** Defaults by role, used for any permission an account does not have stored yet (so nobody loses what they already could do). */
const DEF = {
  rep: { statuses: [], maxDiscountPct: 0, ...ON, viewOverview: false, viewTeamStats: false, viewTeamQuotes: false, viewClients: false, deleteClients: false, importClients: false, editArea: false, managePhases: false, editPrice: false, managePlans: false, customPlan: false },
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
