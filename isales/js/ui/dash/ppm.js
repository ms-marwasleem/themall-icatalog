import { currencyWord } from '../../core/currency.js';
import { planName } from '../../core/plan.js';
import { alertDot } from './alerts.js';
import { h } from '../dom.js';
import { frame, emptyState, goLink } from './layout.js';
import { db, setPpm, can, ppmKey, ppmRows } from '../../data/db.js';
import { dt } from './dt.js';
import { manageLocationsBtn } from './locations.js';
import { dtable } from './table.js';
import { getLang } from '../../i18n.js';

/**
 * Price per m² table (same table component as units / employees). Rows = floor x unit location (only combinations that have units), columns = payment plans.
 * It grows and shrinks by itself: a new plan adds an empty column, a deleted plan removes its column, a unit moved to a new location adds its row. Empty cells are marked.
 */
export function ppmPage({ user, redraw }) {
  const D = dt(), G = D.pp, lang = getLang(), P = db.project;
  if (!can(user, 'price')) return h('div.empty', {}, D.errors.denied);
  if (!P.plans.length) return emptyState(G.noPlans, 'plans');
  const title = p => planName(p, getLang()) || (p.kind === 'cash' ? D.pl.cash : D.pl.yearsN(p.years)), sub = p => p.kind === 'cash' ? '' : ` · ${D.pl.freqs[p.freq] || ''} · ${p.down}%`;
  const rows = () => ppmRows().map(({ f, l }) => ({ key: `${f}|${l.id}`, f, l, label: `${lang === 'en' ? 'Floor ' : 'الدور '}${f} · ${l[lang] || l.ar}` }));
  const cols = [{ key: 'label', label: `${G.floor} · ${G.loc}`, type: 'ro', enumF: true, w: '16rem' },
    ...P.plans.map(p => ({ key: 'p_' + p.id, label: title(p) + sub(p), type: 'num', unit: `${currencyWord(P.currency, lang === 'en' ? 'en' : 'ar')}/${lang === 'en' ? 'm²' : 'م²'}`, pid: p.id, w: '14rem', get: r => P.ppm[ppmKey(r.f, r.l.id, p.id)] ?? '', editable: () => true, cls: r => P.ppm[ppmKey(r.f, r.l.id, p.id)] ? '' : 'miss', sort: r => +P.ppm[ppmKey(r.f, r.l.id, p.id)] || 0 }))];
  const onEdit = (r, c, v) => { const x = setPpm(user, r.f, r.l.id, c.pid, isFinite(v) ? v : 0); return x.err ? x : { ok: true, toast: D.saved }; };
  const missing = rows().reduce((n, r) => n + P.plans.filter(p => !P.ppm[ppmKey(r.f, r.l.id, p.id)]).length, 0);
  return h('div.cpage', {}, ...frame(D.tabs.ppm, [missing ? h('div.warnline', {}, G.missing(missing), alertDot('ppm', user)) : h('div.sub', {}, G.complete)], [dtable({ cols, rows, searchKeys: ['label'], onEdit })], G.intro, [goLink('plans'), manageLocationsBtn(user, redraw)]));
}
