// Job hierarchy: design company's hidden super admin (superAdmin, never visible) > project admin (role 'admin', full control) > general manager (built-in title 'gm', role 'manager')
// > custom titles (doc.titles) at their level > sales manager ('manager') > sales rep ('rep').
// Nobody may add, promote, edit or delete someone of their own level or above, and nobody may grant a role or permission above their own.
// Only the super admin creates project admins. There is exactly ONE general manager (created by the project admin).
// Pure functions (no I/O) so the rules can be tested; mirrored for the UI in isales/js/core/permissions.js.
import { PERM_KEYS, effPerms } from './perms.js';

// Job titles added by the system admin (doc.titles) sit at one of three levels: below the general manager ('upper'), at the sales manager's level, or at the rep's level.
const RANK = { rep: 10, manager: 20, admin: 40 }, LEVEL = { rep: 10, manager: 20, upper: 30 }, GM = 35;
export const GM_ID = 'gm';
export const TITLE_LEVELS = Object.keys(LEVEL);
/** The base role an account of this title level really has (what the rest of the system sees). */
export const levelRole = l => l === 'rep' ? 'rep' : 'manager';
export const rankOf = (u, titles = []) => { if (u?.superAdmin === true) return 50; if (u?.title === GM_ID && u.role === 'manager') return GM; const t = u?.title && titles.find(x => x.id === u.title); return t ? LEVEL[t.level] || 0 : RANK[u?.role] || 0; };
/** Levels (as the dropdown ids: 'admin', 'upper' titles, 'manager', 'rep') this user may give. */
export const canGive = (actor, target, titles = []) => rankOf(target, titles) < rankOf(actor, titles);

/** Shape of the job titles list (only the system admin may change it). */
export function titlesErr(titles, users) {
  if (!Array.isArray(titles) || titles.length > 40) return 'badTitle';
  const ids = new Set(), names = new Set();
  for (const t of titles) {
    if (!t || typeof t.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(t.id) || ids.has(t.id) || ['admin', 'manager', 'rep', GM_ID].includes(t.id)) return 'badTitle';
    const n = typeof t.name === 'string' ? t.name.trim() : ''; if (!n || n.length > 40 || names.has(n)) return 'badTitle';
    if (!LEVEL[t.level] || !t.perms || typeof t.perms !== 'object') return 'badTitle';
    ids.add(t.id); names.add(n);
  }
  for (const u of users) if (u.title === GM_ID) { if (u.role !== 'manager') return 'badTitle'; } else if (u.title) { const t = titles.find(x => x.id === u.title); if (!t) return 'titleInUse'; if (u.role !== levelRole(t.level)) return 'badTitle'; }
  return null;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Does `eff` (the new permissions) give anything that `actorEff` lacks and `oldEff` did not already have? */
function grantsAbove(actorEff, oldEff, eff) {
  for (const k of PERM_KEYS) if (eff[k] === true && oldEff?.[k] !== true && actorEff[k] !== true) return true;
  for (const s of eff.statuses || []) if (!(oldEff?.statuses || []).includes(s) && !(actorEff.statuses || []).includes(s)) return true;
  return (+eff.maxDiscountPct || 0) > Math.max(+oldEff?.maxDiscountPct || 0, +actorEff.maxDiscountPct || 0);
}

/**
 * Checks the change of the users list in a saved document. Returns an error code or null.
 * The actor's own entry and the system admin's entry are checked elsewhere.
 */
export function usersErr(actor, curUsers, incUsers, titles = []) {
  const rk = u => rankOf(u, titles), ar = rk(actor), aEff = effPerms(actor), cur = new Map(curUsers.map(u => [u.id, u])), inc = new Map(incUsers.map(u => [u.id, u]));
  const ids = new Set(); for (const u of incUsers) { if (ids.has(u.id)) return 'denied'; ids.add(u.id); }
  for (const o of curUsers) if (!inc.has(o.id) && !o.superAdmin) { // deleted
    if (actor.role !== 'admin' || rk(o) >= ar) return 'denied';
  }
  for (const u of incUsers) {
    if (u.id === actor.id || u.superAdmin) continue;
    const old = cur.get(u.id);
    if (!old) { // a new account
      if (u.superAdmin) return 'denied';
      if (rk(u) >= ar) return u.role === 'admin' ? 'adminDenied' : 'roleDenied';
      if (u.title === GM_ID && curUsers.some(x => x.title === GM_ID)) return 'gmOnce';
      if (actor.role !== 'admin' && grantsAbove(aEff, null, effPerms(u))) return 'permDenied';
      continue;
    }
    if (same(u, old)) continue;
    if (rk(old) >= ar) return 'levelDenied';
    if (u.role !== old.role || (u.title || '') !== (old.title || '')) {
      if (rk(u) >= ar) return u.role === 'admin' ? 'adminDenied' : 'roleDenied';
      if (u.title === GM_ID && curUsers.some(x => x.title === GM_ID && x.id !== u.id)) return 'gmOnce';
    }
    if (actor.role !== 'admin') {
      const { password, oldPassword, ...rest } = u;
      if (password != null) return 'denied';
      for (const k of ['id', 'createdAt']) if (!same(rest[k], old[k])) return 'denied';
      if (grantsAbove(aEff, effPerms(old), effPerms(u))) return 'permDenied';
    }
  }
  return null;
}
