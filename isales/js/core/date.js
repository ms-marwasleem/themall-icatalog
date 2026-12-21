import { getLang } from '../i18n.js';
const AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = n => String(n).padStart(2, '0');
/** Every date in the tool and the dashboard reads day, month name, year (e.g. 21 ديسمبر 2026), optionally followed by the time. */
export function fmtDate(at, withTime = false) {
  if (!at) return '—'; const d = new Date(at); if (isNaN(d)) return '—'; const ar = getLang() !== 'en';
  const day = `${d.getDate()} ${(ar ? AR : EN)[d.getMonth()]} ${d.getFullYear()}`;
  return withTime ? `${day} ${ar ? '–' : ','} ${p2(d.getHours())}:${p2(d.getMinutes())}` : day;
}
/** Value of an <input type="date"> (yyyy-mm-dd, local) <-> timestamp. */
export const toInputDate = at => { if (!at) return ''; const d = new Date(at); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
export const fromInputDate = v => { if (!v) return null; const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d, 23, 59).getTime(); };
