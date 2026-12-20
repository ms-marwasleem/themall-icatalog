import { h } from './dom.js';
import { t } from '../i18n.js';
import { state, data } from '../store.js';
import { money } from '../core/format.js';
import { miniPlan } from './planView.js';
import { entryInfo } from './planinfo.js';

export function openComparison(channel) {
  const T = t(), F = { monthly: T.monthly, quarterly: T.quarterly, semi: T.semi };
  const rows = state.shortlist.map(it => { const u = data.units[it.code]; return { u, ents: it.plans.map(e => ({ i: entryInfo(u, e) })) }; });
  const entLines = i => [`${i.name} · ${i.sub}`, `${T.price}: ${money(i.q.total)}`].concat(i.q.count ? [`${T.down}: ${money(i.q.down)}`, ...(i.extraText ? [i.extraText] : []), `${T.installment} (${F[i.freq]}): ${money(i.q.installment)}`] : []);
  const msg = `${T.comparison} — iSALES · ${data.project.name}\n` + rows.map(r => `\n${r.u.code} · ${r.u.area} ${T.m2} · ${r.u.front ? T.front : T.back}\n` + r.ents.map(e => entLines(e.i).map(l => '  ' + l).join('\n')).join('\n  —\n')).join('\n');
  const close = () => bg.remove();
  const toast = () => { const e = h('div.toast', {}, T.sent); document.body.append(e); setTimeout(() => e.remove(), 2200); };
  const entBlock = ({ i }) => h('div.ent-block', {}, h('div.en', {}, h('b', {}, i.name), h('span', {}, i.sub)),
    h('table', {}, [[T.price, money(i.q.total)]].concat(i.q.count ? [[T.down, money(i.q.down)], ...(i.extraText ? [[T.extraLbl, i.extraText]] : []), [`${T.installment} (${F[i.freq]})`, money(i.q.installment)]] : []).map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, b)))));
  const bg = h('div.sheet-bg', { onclick: e => e.target === bg && close() },
    h('div.sheet', {}, h('header', {}, h('h3', {}, T.comparison), h('span.lg', {}, `iSALES · ${data.project.name}`)),
      h('div.cols', {}, rows.map(r => h('div.col', {}, h('h4.num', {}, r.u.code), miniPlan(r.u), h('table', {},
        [[T.floor, T.floorNames[r.u.floor]], [T.area, `${r.u.area} ${T.m2}`], [T.position, r.u.front ? T.front : T.back]].map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, b)))), r.ents.map(entBlock)))),
      h('footer', {}, h('button.b.g', { onclick: close }, T.close), h('button.b.g', { disabled: true }, T.savePdf),
        channel === 'mail' ? h('button.b', { onclick: () => { location.href = `mailto:?subject=${encodeURIComponent(T.comparison)}&body=${encodeURIComponent(msg)}`; toast(); } }, T.email)
          : h('button.b.t', { onclick: () => { window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank'); toast(); } }, T.sendWa))));
  document.body.append(bg);
}
