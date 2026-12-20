import { h } from '../dom.js';
import { db, setPpm, can, ppmKey, locById } from '../../data/db.js';
import { dt } from './dt.js';
import { numIn, done } from './fields.js';
import { getLang } from '../../i18n.js';

/**
 * Price per m² grid. Rows = floor x location, columns = payment plans. It grows and shrinks by itself:
 * a new plan adds an empty column, a deleted plan removes its column, same for locations (rows). Empty cells are for the admin to fill.
 */
export function ppmPage({ user }) {
  const D = dt(), G = D.pp, lang = getLang(), P = db.project;
  if (!can(user, 'price')) return h('div.empty', {}, D.errors.denied);
  const rows = P.floors.flatMap(f => P.locations.map(l => ({ f: f.code, l })));
  if (!P.plans.length || !rows.length) return h('div.empty', {}, G.noPlans);
  const nUnits = (f, l) => Object.values(db.units).filter(u => u.floor === f && u.loc === l).length;
  const title = p => p.kind === 'cash' ? D.pl.cash : D.pl.yearsN(p.years), sub = p => p.kind === 'cash' ? '' : `${D.pl.freqs[p.freq] || ''} · ${p.down}%`;
  let missing = 0;
  const body = rows.map(({ f, l }) => h('tr', {}, h('td.rl', {}, `${lang === 'en' ? 'Floor ' : 'الدور '}${f} · ${l[lang] || l.ar}`, h('small.dim', {}, ` (${nUnits(f, l.id)} ${G.units})`)),
    ...P.plans.map(p => { const v = P.ppm[ppmKey(f, l.id, p.id)]; if (!v) missing++;
      return h('td.cell' + (v ? '' : '.miss'), {}, numIn(v ?? '', x => { const r = setPpm(user, f, l.id, p.id, isFinite(x) ? x : 0); return r.err ? r : { msg: D.saved }; }, { w: '9rem' })); })));
  return h('div.cpage', {}, h('div.sub', {}, G.intro), missing ? h('div.warnline', {}, G.missing(missing)) : h('div.sub', {}, G.complete),
    h('div.dt-wrap', {}, h('table.ppm-grid', {}, h('thead', {}, h('tr', {}, h('th', {}, `${G.floor} · ${G.loc}`), ...P.plans.map(p => h('th', {}, title(p), h('small', {}, sub(p) || ' ')))), ), h('tbody', {}, body))));
}
