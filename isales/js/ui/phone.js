/** Phone helpers: clean number for WhatsApp / key for comparison. Local numbers are assumed Egyptian (leading 0 -> 20). */
import { latinDigits } from '../core/text.js';
export const digits = p => latinDigits(p).replace(/\D/g, '');
export function intl(p) { let d = digits(p); if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '20' + d.slice(1); return d; }
export const whatsappUrl = (p, text) => `https://wa.me/${intl(p)}${text ? '?text=' + encodeURIComponent(text) : ''}`;
export const phoneValid = p => { const d = intl(p); return d.length >= 8 && d.length <= 15; };
