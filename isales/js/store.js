import { units as rawUnits, geometry } from './data/themall.units.js';
import { project, users as mockUsers } from './data/themall.project.js';
import { listPrice, defaultCustom } from './core/pricing.js';
const subs = new Set();
const units = structuredClone(rawUnits); // live (mutable) copy; dashboard sync will replace this
const prices = Object.values(units).map(listPrice), areas = Object.values(units).map(u => u.area);
export const bounds = { price: [Math.floor(Math.min(...prices) / 1e5) * 1e5, Math.ceil(Math.max(...prices) / 1e5) * 1e5], area: [Math.min(...areas), Math.max(...areas)] };
const fresh = () => ({
  route: 'home', floor: 'G', selected: null, panel: 'floor', planId: 'y5', downPct: null, freq: 'monthly', cp: defaultCustom(project.customPlan),
  shortlist: [], picks: {}, cpOpen: false, showShortlist: false, zoomFloor: null, fstatus: null, fact: null,
  filters: { price: [...bounds.price], area: [...bounds.area], acts: new Set(), floor: null, pos: null, years: null }
});
export const state = fresh();
/** New client: clears every selection/input (not the unit data). */
export const resetSession = () => Object.assign(state, fresh());
const ls = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const users = ls.get('isales.users') || structuredClone(mockUsers);
if (ls.get('isales.defaultPlan')) project.defaultPlanId = ls.get('isales.defaultPlan');
export const data = { units, geometry, project, users, user: users.find(u => u.id === ls.get('isales.session')) || null };
export const saveUsers = () => ls.set('isales.users', users);
export const saveDefaultPlan = id => { project.defaultPlanId = id; ls.set('isales.defaultPlan', id); };
export function login(username, password) { const u = users.find(x => x.username === username.trim().toLowerCase() && x.password === password); if (!u) return false; data.user = u; ls.set('isales.session', u.id); return true; }
export function logout() { data.user = null; ls.set('isales.session', null); resetSession(); }
export const subscribe = fn => (subs.add(fn), () => subs.delete(fn));
export function set(patch, silent) { Object.assign(state, patch); if (!silent) subs.forEach(f => f(state)); }
/** Payment plans picked for a unit (registered ids + optional custom). Single source for the unit panel AND the shortlist. */
export const plansOf = code => state.picks[code] || [];
export const emit = () => subs.forEach(f => f(state));
export const floorUnits = code => Object.values(units).filter(u => u.floor === code);
