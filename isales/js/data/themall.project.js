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
  // Payment plans: priceFactor = uplift/discount applied on the cash list price. No interest.
  plans: [
    { id: 'cash', kind: 'cash', years: 0, priceFactor: 0.9, discountPct: 10 },
    { id: 'y5', kind: 'installment', years: 5, down: 20, downMin: 10, downMax: 50, priceFactor: 1 },
    { id: 'y7', kind: 'installment', years: 7, down: 10, downMin: 10, downMax: 40, priceFactor: 1.08 }
  ],
  frequencies: { monthly: 12, quarterly: 4, semi: 2 }
};
// Mock signed-in employee: permissions are defined by the dashboard admin.
export const currentUser = { id: 'u1', name: 'أحمد', role: 'manager', perms: { statuses: ['available', 'reserved', 'sold'], editPrice: false, maxDiscountPct: 5 } };
