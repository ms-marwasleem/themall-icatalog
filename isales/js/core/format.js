import { getLang, t } from '../i18n.js';
export const nf = n => Math.round(n).toLocaleString('en-US');
export const money = n => getLang() === 'ar' ? `${nf(n)} ${t().egp}` : `${t().egp} ${nf(n)}`;
export const millions = n => (n / 1e6).toFixed(2);
