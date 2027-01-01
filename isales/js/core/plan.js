// Tiny shared plan helpers (no imports, so both the data layer and the pricing logic can use them).
/** How many times a recurring named payment repeats per year. Monthly belongs to installments only. */
export const PER_YEAR = { quarterly: 4, semi: 2, yearly: 1 };
export const PAY_FREQS = ['quarterly', 'semi', 'yearly'];
export const INST_FREQS = ['monthly', 'quarterly', 'semi', 'none'];
/** A plan's own name (set in the dashboard, per language), or null when it has none and the generated name («5 سنوات», «كاش») applies. */
export const planName = (p, lang) => { const n = p?.name; const v = !n ? '' : typeof n === 'string' ? n : (n[lang] || n.ar || n.en || ''); return String(v).trim() || null; };
/** Times one named payment is paid: once, or repeated over the whole plan duration at its frequency. */
export const payCount = (x, plan) => x.mode === 'every' ? Math.max(1, plan.years * (PER_YEAR[x.every] || 1)) : 1;
