// Mock project config (will come from the dashboard API). Shape = the shared data contract.
export const project = {
  id: 'themall', name: 'THE MALL', photos: ['cover', '1', '2', '3', '4', '5', '6', '7', '8', '9'], cover: ['cover', '2', '8'],
  stats: { floors: 2, restrooms: 8, fountain: 1 },
  floors: [
    { code: 'G', services: ['cafe', 'gym'], restrooms: 4, prayer: 1, escalators: 2 },
    { code: '1', services: ['cafeteria', 'gym'], restrooms: 4, prayer: 1, escalators: 2 }
  ],
  mapPin: { x: 47.5, y: 46 },
  landmarks: [
    { id: 'mosque', kind: 'mosque', x: 30, y: 30, km: 0.8, min: 3 },
    { id: 'school', kind: 'school', x: 74, y: 28, km: 1.2, min: 4 },
    { id: 'metro', kind: 'metro', x: 24, y: 68, km: 2.1, min: 7 },
    { id: 'hospital', kind: 'hospital', x: 78, y: 70, km: 1.6, min: 5 },
    { id: 'club', kind: 'club', x: 50, y: 20, km: 2.8, min: 9 }
  ],
  currency: { ar: 'ج.م', en: 'EGP' }, // set by the dashboard admin per project
  // Highlights shown as cards on the home screen: n = count, label comes from i18n (hl.<id>)
  highlights: [
    { id: 'floors', icon: 'layers', n: 2 }, { id: 'units', icon: 'store', n: 26 }, { id: 'wc', icon: 'wc', n: 8 }, { id: 'escalators', icon: 'escalator', n: 4 },
    { id: 'games', icon: 'gamepad', n: 1 }, { id: 'prayer', icon: 'mosque', n: 1 }, { id: 'garage', icon: 'car', n: 300 }, { id: 'fountain', icon: 'drop', n: 1 }
  ],
  // Registered payment plans (defined in the dashboard). Down payment and installment frequency are FIXED per plan. No interest.
  plans: [
    { id: 'cash', kind: 'cash', years: 0, priceFactor: 0.9, discountPct: 10 },
    { id: 'y5', kind: 'installment', years: 5, down: 20, freq: 'monthly', priceFactor: 1 },
    { id: 'y7', kind: 'installment', years: 7, down: 10, freq: 'quarterly', priceFactor: 1.08 }
  ],
  defaultPlanId: 'y5', // chosen by the dashboard admin
  frequencies: { monthly: 12, quarterly: 4, semi: 2 },
  // Rules for the custom plan (dashboard admin sets them; mock values here).
  // years: {mode:'list', list:[..]} -> buttons, or {mode:'range', min, max} -> slider.
  customPlan: {
    years: { mode: 'list', list: [3, 5, 7, 10] }, yearsFactor: { 3: 1, 5: 1, 7: 1.08, 10: 1.15 },
    freqFactor: { monthly: 1, quarterly: 0.99, semi: 0.98 },
    down: { min: 10, max: 100, def: 20 }, frequencies: ['monthly', 'quarterly', 'semi'],
    extras: { kinds: ['yearly', 'semi', 'quarterly'], perYear: { yearly: 1, semi: 2, quarterly: 4 }, maxPctEach: 50, maxTotalPct: 70, factor: { yearly: 1.01, semi: 1.015, quarterly: 1.02 } }
  }
};
/** Seed accounts (first run only; afterwards the data layer, db.js, owns them). Passwords are demo only: the real server will store hashes. */
const P = (statuses, editArea, editPrice, managePlans, customPlan, maxDiscountPct) => ({ statuses, editArea, editPrice, managePlans, customPlan, maxDiscountPct });
const ALL = ['available', 'reserved', 'sold'];
export const users = [
  { id: 'u0', username: 'admin', password: 'admin123', name: 'مدير النظام', email: 'admin@isales.demo', role: 'admin', active: true, perms: P(ALL, true, true, true, true, 100) },
  { id: 'u1', username: 'ahmed', password: '1234', name: 'أحمد', email: 'ahmed@isales.demo', role: 'manager', active: true, perms: P(ALL, true, false, false, true, 5) },
  { id: 'u2', username: 'sara', password: '1234', name: 'سارة', email: 'sara@isales.demo', role: 'rep', active: true, perms: P(['reserved'], false, false, false, false, 2) }
];
