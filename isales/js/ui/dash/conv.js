/** محتملون = لم يصلهم عرض سعر بعد؛ فعليون (فرص بيع) = وصلوا إلى مرحلة عرض السعر وما بعدها (التعاقد منهم). */
export const LEAD = ['new', 'interested'], OPP = ['quoted', 'viewing', 'negotiating', 'reserved', 'sold'];
export const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 + '%' : '—';
export const funnelCounts = list => { const n = k => list.filter(c => c.status === k).length; return { all: list.length, lead: list.filter(c => LEAD.includes(c.status)).length, opp: list.filter(c => OPP.includes(c.status)).length, sold: n('sold'), lost: n('notint'), quoted: list.filter(c => OPP.includes(c.status)).length }; };
