/** Phone helpers: clean number for WhatsApp / key for comparison. Local numbers are assumed Egyptian (leading 0 -> 20). */
import { latinDigits } from '../core/text.js';
export const digits = p => latinDigits(p).replace(/\D/g, '');
export function intl(p) { let d = digits(p); if (d.startsWith('00')) d = d.slice(2); else if (d.startsWith('0')) d = '20' + d.slice(1); return d; }
export const whatsappUrl = (p, text) => `https://wa.me/${intl(p)}${text ? '?text=' + encodeURIComponent(text) : ''}`;
/** A phone number: digits (Arabic digits accepted), optional + or 00 at the start (country code), spaces, dashes and brackets. Without a country code a local number (leading 0) is accepted. */
export const phoneValid = p => { const v = latinDigits(p).trim(); if (!/^(\+|00)?[\d\s\-()]+$/.test(v)) return false; const d = intl(v); return d.length >= 8 && d.length <= 15; };
/** Keep only what a phone number may contain while typing. */
export const cleanPhoneInput = v => { const x = latinDigits(v).replace(/[^\d\s\-()+]/g, ''); return (x.startsWith('+') ? '+' : '') + x.replace(/\+/g, ''); };
export const EMAIL_RE = /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;
export const emailValid = e => EMAIL_RE.test(String(e || '').trim());
/** Keep only ASCII characters (no spaces) while typing an email address. */
export const cleanEmailInput = v => String(v || '').replace(/[^\x21-\x7E]/g, '');
/** Number as a comparison key (same rule as the server): digits only, no 00 / country code 20 / leading 0. Used for the per-number call / WhatsApp flags. */
export const phoneKey = p => { let d = digits(p); if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('20') && d.length === 12) d = d.slice(2); if (d.startsWith('0')) d = d.slice(1); return d; };
