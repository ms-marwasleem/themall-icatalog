// Rows of one payment-plan quote (shared by the comparison sheet, the PDF and the client web page).
import { t } from '../i18n.js';
import { money } from './format.js';
export const FREQ = () => ({ monthly: t().monthly, quarterly: t().quarterly, semi: t().semi, yearly: t().yearly });
export const planRows = i => { const T = t(), q = i.q;
  return [[T.total, money(q.total)]].concat(!q.cash ? [[T.downPay, `${money(q.down)} (${q.downPct}%)`],
    ...(i.extraText ? [[i.extraText, money(q.extraAmt)]] : []), ...(q.payments || []).map(x => [x.mode === 'every' ? `${x.name} × ${x.count} (${FREQ()[x.every]})` : (x.due ? `${x.name} (${x.due})` : x.name), money(x.each)]),
    ...(q.count ? [[`${T.installment} (${FREQ()[i.freq]})`, money(q.installment)], [T.instalments, T.nInst(q.count)]] : [[T.noInst, ''], ...(q.rest > 0 ? [[T.remaining, money(q.rest)]] : [])])] : []).concat(q.maint ? [[q.maint.due ? `${T.maint} (${q.maint.due})` : T.maint, money(q.maint.amt)]] : []); };
