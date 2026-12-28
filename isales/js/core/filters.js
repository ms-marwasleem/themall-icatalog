import { listPrice } from './pricing.js';
import { effStatus } from '../data/db.js';
/** Calculator filter. Empty set / null = "all". Only available units are returned. */
export function filterUnits(units, f, plans) {
  return Object.values(units).filter(u => {
    if (effStatus(u) !== 'available') return false;
    const p = listPrice(u); if (!(p > 0)) return false;
    if (p < f.price[0] || p > f.price[1]) return false;
    if (u.area < f.area[0] || u.area > f.area[1]) return false;
    if (f.acts.size && !u.acts.some(a => f.acts.has(a))) return false;
    if (f.floor && u.floor !== f.floor) return false;
    if (f.pos && f.pos !== u.loc) return false;
    if (f.years != null && !plans.some(pl => pl.years === f.years)) return false;
    return true;
  }).sort((a, b) => listPrice(a) - listPrice(b));
}
