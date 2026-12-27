import { geometry } from './data/units-geometry.js';
import { db, onChange, login as dbLogin, listPriceOf, ppmFor, clearEmpDisc } from './data/db.js';
import { defaultCustom } from './core/pricing.js';
import { setCurrency, setFloors } from './i18n.js';
import { mode } from './data/db.js';
import { serverLogin, endSession } from './sync.js';
const subs = new Set();
const units = db.units, project = db.project; // live documents owned by the data layer
const ls = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const calcBounds = () => { const us = Object.values(units).filter(u => listPriceOf(u) > 0), p = us.map(listPriceOf), a = us.map(u => u.area); return { price: [Math.floor(Math.min(...p) / 1e5) * 1e5, Math.ceil(Math.max(...p) / 1e5) * 1e5], area: [Math.min(...a), Math.max(...a)] }; };
export const bounds = calcBounds();
const fresh = () => ({
  route: 'home', floor: 'G', selected: null, panel: 'floor', planId: project.defaultPlanId, downPct: null, freq: 'monthly', cp: defaultCustom(project.customPlan),
  shortlist: [], picks: {}, cpOpen: false, showShortlist: false, zoomFloor: null, fstatus: null, fact: null,
  filters: { price: [...bounds.price], area: [...bounds.area], acts: new Set(), floor: null, pos: null, years: null }
});
setFloors(project.floors);
export const state = fresh();
/** New client: clears every selection/input (not the unit data). */
export const resetSession = () => { clearEmpDisc(); Object.assign(state, fresh()); };
export const data = { units, geometry, project, users: db.users, user: db.users.find(u => u.id === ls.get('isales.session')) || null };
if (data.user && !data.user.active) data.user = null;
const finishLogin = r => { if (r.err) return r; data.user = r.user; ls.set('isales.session', r.user.id); return r; };
/** Sign in. With a server it is checked there (async); without one the local demo accounts are used. */
export function login(id, password) { return mode.server ? serverLogin(id, password).then(finishLogin) : finishLogin(dbLogin(id, password)); }
/** keepAuth: stay connected to the server (used while a forced password change is pending). */
export function logout(keepAuth) { data.user = null; ls.set('isales.session', null); if (!keepAuth) { endSession(); try { localStorage.removeItem('isales.clients.v1'); localStorage.removeItem('isales.shares.v1'); } catch { /* ignore */ } } resetSession(); }
export const subscribe = fn => (subs.add(fn), () => subs.delete(fn));
export function set(patch, silent) { Object.assign(state, patch); if (!silent) subs.forEach(f => f(state)); }
/** Payment plans picked for a unit (registered ids + optional custom). Single source for the unit panel AND the shortlist. */
export const plansOf = code => state.picks[code] || [];
export const emit = () => subs.forEach(f => f(state));
export const floorUnits = code => Object.values(units).filter(u => u.floor === code);

/** Live data changed (this tab or another device): keep the tool consistent without touching its look. */
onChange(() => {
  const nb = calcBounds(), f = state.filters;
  if (f.price[0] === bounds.price[0] && f.price[1] === bounds.price[1]) f.price = [...nb.price]; else f.price = [Math.max(nb.price[0], f.price[0]), Math.min(nb.price[1], f.price[1])];
  if (f.area[0] === bounds.area[0] && f.area[1] === bounds.area[1]) f.area = [...nb.area]; else f.area = [Math.max(nb.area[0], f.area[0]), Math.min(nb.area[1], f.area[1])];
  Object.assign(bounds, nb);
  const ids = new Set(project.plans.map(p => p.id));
  for (const c of Object.keys(state.picks)) { state.picks[c] = state.picks[c].filter(e => e.id === 'custom' || (ids.has(e.id) && units[c] && ppmFor(units[c], e.id) > 0)); if (!state.picks[c].length) delete state.picks[c]; }
  if (!ids.has(state.planId)) state.planId = project.defaultPlanId;
  { const C = project.customPlan, cp = state.cp;
    if (cp.years < C.years.min || cp.years > C.years.max || !C.frequencies.includes(cp.freq) || (cp.extra && !C.extras.kinds.includes(cp.extra.kind))) state.cp = defaultCustom(C);
    cp.downPct = Math.max(C.down.min, Math.min(C.down.max, cp.downPct)); }
  state.shortlist = state.shortlist.filter(it => units[it.code]);
  if (!project.floors.some(f => f.code === state.floor) && project.floors.length) state.floor = project.floors[0].code;
  setCurrency(project.currency); setFloors(project.floors);
  const me = data.user && db.users.find(u => u.id === data.user.id);
  if (data.user && (!me || !me.active)) { data.user = null; ls.set('isales.session', null); } else if (me) data.user = me;
  subs.forEach(f => f(state));
});
