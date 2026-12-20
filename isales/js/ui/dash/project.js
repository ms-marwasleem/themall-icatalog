import { h } from '../dom.js';
import { db, saveProject, resetDemo, isAdmin } from '../../data/db.js';
import { dt } from './dt.js';
import { fld, numIn, txtIn, selIn, done } from './fields.js';
import { ask, toast } from '../dialog.js';

/** Project info that feeds the tool: name, currency, home numbers, nearby distances. Admin only. */
export function projectPage({ user, redraw }) {
  const D = dt(), P = D.pr;
  if (!isAdmin(user)) return h('div.empty', {}, D.errors.denied);
  const pr = db.project, save = patch => { const r = saveProject(user, patch); if (r.err) { setTimeout(redraw, 0); return r; } return { msg: D.saved }; };
  const hl = id => pr.highlights.find(x => x.id === id);
  const setHl = (id, v) => save({ highlights: pr.highlights.map(x => x.id === id ? { ...x, n: Math.round(v) } : x) });
  const setLm = (id, k, v) => save({ landmarks: pr.landmarks.map(x => x.id === id ? { ...x, [k]: v } : x) });
  const lang = document.documentElement.lang === 'en';
  return h('div.cpage', {},
    h('div.card2', {}, fld(P.name, txtIn(pr.name, v => save({ name: v }), { w: '24rem' })),
      h('h4', {}, P.cur), h('div.plbody', {}, fld(P.curAr, txtIn(pr.currency.ar, v => save({ currency: { ...pr.currency, ar: v } }), { w: '10rem' })), fld(P.curEn, txtIn(pr.currency.en, v => save({ currency: { ...pr.currency, en: v } }), { w: '10rem' })))),
    h('div.card2', {}, h('h4', {}, P.plan), h('div.plbody', {},
      fld(P.frontSide, selIn(pr.plan.frontSide, ['top', 'bottom', 'left', 'right'].map(k => [k, P.sides[k]]), v => save({ plan: { ...pr.plan, frontSide: v } }))),
      fld(P.northDeg, numIn(pr.plan.northDeg, v => isFinite(v) ? save({ plan: { ...pr.plan, northDeg: v } }) : { err: 'numBad' }, { w: '8rem', suffix: '°' }))), h('div.sub.dim', {}, P.northHint)),
    h('div.card2', {}, h('h4', {}, P.stats), h('div.plbody', {}, ['wc', 'escalators', 'games', 'prayer', 'garage', 'fountain'].map(id => hl(id) && fld(P.hl[id], numIn(hl(id).n, v => v >= 0 ? setHl(id, v) : { err: 'numBad' }, { w: '9rem' }))))),
    h('div.card2', {}, h('h4', {}, P.landmarks), pr.landmarks.map(l => h('div.payrow', {}, h('b', {}, P.lmName[l.kind] || l.id), numIn(l.km, v => v >= 0 ? setLm(l.id, 'km', v) : { err: 'numBad' }, { w: '8rem', suffix: P.km }), numIn(l.min, v => v >= 0 ? setLm(l.id, 'min', Math.round(v)) : { err: 'numBad' }, { w: '8rem', suffix: P.min })))),
    h('div.sub', {}, P.photos),
    h('div.card2.demo', {}, h('h4', {}, P.demo), h('button.pill.danger', { onclick: async () => { if (await ask(P.reset, P.resetMsg, P.resetBtn)) { resetDemo(); toast(D.saved); } } }, P.resetBtn)));
}
