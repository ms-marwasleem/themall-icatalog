// Employee permissions: keys, role defaults, effective permissions (same defaults as isales/js/core/permissions.js)
export const PERM_KEYS = ['editArea', 'managePhases', 'editPrice', 'managePlans', 'customPlan', 'viewOverview', 'viewReports', 'viewTeamStats', 'exportData', 'sendToClient', 'viewTeamQuotes', 'viewClients', 'transferClients', 'deleteClients', 'importClients', 'viewCatalog'];
export const PERM_ON = Object.fromEntries(PERM_KEYS.map(k => [k, true]));
export const PERM_DEF = {
  rep: { statuses: [], maxDiscountPct: 0, ...PERM_ON, viewOverview: false, viewTeamStats: false, viewTeamQuotes: false, viewClients: false, deleteClients: false, importClients: false, viewCatalog: false, editArea: false, managePhases: false, editPrice: false, managePlans: false, customPlan: false },
  manager: { statuses: [], maxDiscountPct: 0, ...PERM_ON, editArea: false, managePhases: false, editPrice: false, managePlans: false, customPlan: false }
};
export function effPerms(u) {
  if (u?.role === 'admin') return { ...u.perms, statuses: ['available', 'reserved', 'sold'], ...PERM_ON, maxDiscountPct: 100, v: 2 };
  const p = u?.perms || {}, o = { ...(PERM_DEF[u?.role] || PERM_DEF.rep), ...p };
  if (u?.role === 'manager' && !p.v) o.viewClients = true; // before v2 a manager always saw every client
  o.v = 2; return o;
}
