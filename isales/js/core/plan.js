// Tiny shared plan helpers (no imports, so both the data layer and the pricing logic can use them).
/** How many times a recurring named payment repeats per year. Monthly belongs to installments only. */
export const PER_YEAR = { quarterly: 4, semi: 2, yearly: 1 };
export const PAY_FREQS = ['quarterly', 'semi', 'yearly'];
export const INST_FREQS = ['monthly', 'quarterly', 'semi', 'none'];
/** Times one named payment is paid: once, or repeated over the whole plan duration at its frequency. */
export const payCount = (x, plan) => x.mode === 'every' ? Math.max(1, plan.years * (PER_YEAR[x.every] || 1)) : 1;
