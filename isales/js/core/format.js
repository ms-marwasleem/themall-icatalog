import { getLang, t } from '../i18n.js';
export const nf = n => Math.round(n).toLocaleString('en-US');
/** Arabic reads number first, then its unit. Wrapped in an RTL isolate so it stays that way inside LTR number boxes. */
export const iso = s => getLang() === 'ar' ? `\u2067${s}\u2069` : s;
export const money = n => getLang() === 'ar' ? iso(`${nf(n)} ${t().egp}`) : `${t().egp} ${nf(n)}`;
export const millions = n => (n / 1e6).toFixed(2);
/** The ONE way to show a count next to a name (list items, chips, tabs, headings, filters): «الكل (2)». */
export const withCount = (label, n) => `${label} (${n})`;
