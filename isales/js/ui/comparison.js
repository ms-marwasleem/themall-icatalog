import { h } from './dom.js';
import { t, getLang } from '../i18n.js';
import { state, data } from '../store.js';
import { quote } from '../core/pricing.js';
import { money } from '../core/format.js';
import { miniPlan } from './planView.js';

export function openComparison(channel) {
  const T = t(), plans = data.project.plans;
  const rows = state.shortlist.map(it => { const u = data.units[it.code], p = plans.find(x => x.id === it.planId), q = quote(u, p, { downPct: it.downPct ?? p.down, freq: it.freq }, data.project.frequencies); return { u, p, q }; });
  const planTxt = ({ p, q }) => p.kind === 'cash' ? `${T.cash} · ${T.discount(p.discountPct)}` : `${T.years(p.years)} · ${T.downPct(q.downPct)}`;
  const msg = `${T.comparison} — iSALES · ${data.project.name}\n` + rows.map(r => `${r.u.code}: ${r.u.area} ${T.m2} · ${money(r.q.total)} · ${planTxt(r)}`).join('\n');
  const close = () => bg.remove();
  const toast = () => { const e = h('div.toast', {}, T.sent); document.body.append(e); setTimeout(() => e.remove(), 2200); };
  const bg = h('div.sheet-bg', { onclick: e => e.target === bg && close() },
    h('div.sheet', {}, h('header', {}, h('h3', {}, T.comparison), h('span.lg', {}, `iSALES · ${data.project.name}`)),
      h('div.cols', {}, rows.map(r => h('div.col', {}, h('h4.num', {}, r.u.code), miniPlan(r.u), h('table', {},
        [[T.floor, T.floorNames[r.u.floor]], [T.area, `${r.u.area} ${T.m2}`], [T.position, r.u.front ? T.front : T.back], [T.price, money(r.q.total)], [T.plan, planTxt(r)]].map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, b))))))),
      h('footer', {}, h('button.b.g', { onclick: close }, T.close), h('button.b.g', { disabled: true }, T.savePdf),
        channel === 'mail' ? h('button.b', { onclick: () => { location.href = `mailto:?subject=${encodeURIComponent(T.comparison)}&body=${encodeURIComponent(msg)}`; toast(); } }, T.email)
          : h('button.b.t', { onclick: () => { window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank'); toast(); } }, T.sendWa))));
  document.body.append(bg);
}
