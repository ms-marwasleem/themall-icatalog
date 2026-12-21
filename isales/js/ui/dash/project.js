import { h, s } from '../dom.js';
import { db, saveProject, isAdmin, addPhoto, deletePhoto, setPhotoHome } from '../../data/db.js';
import { geometry } from '../../data/units-geometry.js';
import { compass } from '../compass.js';
import { icon } from '../icons.js';
import { dt, errMsg } from './dt.js';
import { fld, numIn, txtIn, selIn, done } from './fields.js';
import { ask, formDlg, toast } from '../dialog.js';
import { getLang } from '../../i18n.js';

const uid = p => p + Math.random().toString(36).slice(2, 8);
const FEAT_ICONS = ['store', 'layers', 'wc', 'escalator', 'gamepad', 'mosque', 'car', 'drop', 'star', 'home', 'pin'], PLACE_KINDS = ['mosque', 'school', 'metro', 'hospital', 'club', 'pin'];
let selPlace = null;

/** The admin points the red needle at the real north on the ground-floor plan. The compass is then drawn on every floor plan and in client files. */
function northSetter(pr, save, P) {
  const g = geometry.G, [vx, vy, vw, vh] = g.view; let deg = pr.plan.northDeg || 0, drag = false;
  const SZ = 190, out = h('b.num', {}, deg + '°');
  const needle = s('g', {}), ticks = [...Array(36)].map((_, i) => { const a = i * 10 * Math.PI / 180, r1 = i % 9 === 0 ? 62 : 68, r2 = 74; return s('line', { x1: Math.sin(a) * r1, y1: -Math.cos(a) * r1, x2: Math.sin(a) * r2, y2: -Math.cos(a) * r2, stroke: 'rgba(8,14,28,.45)', 'stroke-width': i % 9 === 0 ? 2.4 : 1.2 }); });
  const paint = () => { needle.setAttribute('transform', `rotate(${deg})`); out.textContent = Math.round(deg) + '°'; };
  needle.append(s('path', { d: 'M0 -58 L11 0 L-11 0 Z', fill: '#E5484D' }), s('path', { d: 'M0 58 L11 0 L-11 0 Z', fill: '#B7BECB' }), s('circle', { r: 4.5, fill: '#fff', stroke: '#E5484D', 'stroke-width': 2 }), s('circle', { cy: -58, r: 11, fill: 'rgba(229,72,77,.25)', stroke: '#E5484D', 'stroke-width': 1.5 }));
  const svg = s('svg', { viewBox: '-84 -84 168 168', class: 'ns-compass', width: SZ, height: SZ }, s('circle', { r: 76, fill: '#fff', stroke: '#E2BC70', 'stroke-width': 2.5 }), ...ticks, needle);
  const at = e => { const r = svg.getBoundingClientRect(); deg = ((Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))) * 180 / Math.PI) + 360) % 360; deg = Math.round(deg); paint(); };
  svg.addEventListener('pointerdown', e => { drag = true; svg.setPointerCapture(e.pointerId); at(e); });
  svg.addEventListener('pointermove', e => { if (drag) at(e); });
  const end = () => { if (!drag) return; drag = false; done(save({ plan: { ...pr.plan, northDeg: deg } })); };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end); paint();
  const planSvg = s('svg', { viewBox: `${vx} ${vy} ${vw} ${vh}`, class: 'ns-plan' }, s('image', { href: `assets/plan-bg/G.webp`, x: g.bg.x, y: g.bg.y, width: g.bg.w, height: g.bg.h }));
  return h('div.northset', {}, h('div.ns-planbox', {}, planSvg, h('div.cp-live', {}, compass(deg))), h('div.ns-ctl', {}, svg, h('div.ns-read', {}, P.northDeg + ': ', out)));
}

/** Icon chooser: a small button showing the current icon + a dropdown arrow; clicking opens a grid of icon shapes. */
function iconPick(cur, onPick) {
  const btn = h('button.iconpick', { type: 'button', onclick: e => { e.stopPropagation(); if (pop.isConnected) return close(); const r = btn.getBoundingClientRect();
    pop.style.top = Math.min(r.bottom + 6, innerHeight - 170) + 'px'; pop.style.left = Math.max(8, Math.min(r.left, innerWidth - 220)) + 'px'; document.body.append(pop); setTimeout(() => document.addEventListener('click', close, { once: true }), 0); } }, h('span.ic', { html: icon(cur) }), h('span.caret', {}, '▾'));
  const close = () => pop.remove();
  const pop = h('div.iconpop', {}, FEAT_ICONS.map(k => h('button.iconopt' + (k === cur ? '.on' : ''), { type: 'button', onclick: () => { close(); onPick(k); }, html: icon(k) })));
  return btn;
}

/** Resize an uploaded image so it fits comfortably in the device storage. */
const shrink = file => new Promise((ok, no) => { const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', .8)); };
  img.onerror = () => { URL.revokeObjectURL(url); no(); }; img.src = url; });

/** Project info that feeds the tool: name, currency, north direction, mall features, nearby places, photos. Admin only. */
export function projectPage({ user, redraw }) {
  const D = dt(), P = D.pr, lang = getLang();
  if (!isAdmin(user)) return h('div.empty', {}, D.errors.denied);
  const pr = db.project, save = patch => { const r = saveProject(user, patch); if (r.err) { setTimeout(redraw, 0); return r; } return { msg: D.saved }; };
  const nm = x => x.name?.[lang] || x.name?.ar || '';
  const setHl = (id, patch) => save({ highlights: pr.highlights.map(x => x.id === id ? { ...x, ...patch, name: patch.name ? { ...x.name, ...patch.name } : x.name } : x) });
  const setLm = (id, patch) => save({ landmarks: pr.landmarks.map(x => x.id === id ? { ...x, ...patch, name: patch.name ? { ...x.name, ...patch.name } : x.name } : x) });

  /* ---- mall features ---- */
  const featRow = x => h('div.payrow', {}, h('span.ic', { html: icon(x.icon) }),
    txtIn(x.name?.ar || '', v => v.trim() ? setHl(x.id, { name: { ar: v.trim() } }) : { err: 'nameEmpty' }, { w: '15rem', ph: P.featNameAr }), txtIn(x.name?.en || '', v => v.trim() ? setHl(x.id, { name: { en: v.trim() } }) : { err: 'nameEmpty' }, { w: '15rem', ph: P.featNameEn, dir: 'ltr' }),
    x.id === 'units' ? h('span.sub', {}, P.auto) : numIn(x.n, v => v >= 0 ? setHl(x.id, { n: Math.round(v) }) : { err: 'numBad' }, { w: '9rem' }),
    iconPick(x.icon, v => { done(setHl(x.id, { icon: v })); redraw(); }),
    h('button.pill.sm.danger', { onclick: async () => { if (!await ask(P.featDel, P.featDelMsg(nm(x)), D.delete)) return; done(save({ highlights: pr.highlights.filter(y => y.id !== x.id) })); redraw(); } }, D.delete));
  const addFeat = () => formDlg(P.featAdd, [{ key: 'ar', label: P.featNameAr }, { key: 'en', label: P.featNameEn, dir: 'ltr' }, { key: 'n', label: P.featN, type: 'number', value: 1 }, ],
    v => { if (!v.ar.trim() || !v.en.trim()) return D.errors.nameEmpty; if (!(v.n >= 0)) return D.errors.numBad; const r = save({ highlights: [...pr.highlights, { id: uid('f'), icon: 'star', n: Math.round(v.n), name: { ar: v.ar.trim(), en: v.en.trim() } }] }); if (r.err) return errMsg(r.err); toast(D.saved); }, { okLabel: D.add });

  /* ---- nearby places ---- */
  const placeRow = l => h('div.payrow' + (selPlace === l.id ? '.selrow' : ''), {}, h('button.pill.sm' + (selPlace === l.id ? '.on' : ''), { onclick: () => { selPlace = l.id; redraw(); } }, '◎'),
    txtIn(l.name?.ar || '', v => v.trim() ? setLm(l.id, { name: { ar: v.trim() } }) : { err: 'nameEmpty' }, { w: '14rem', ph: P.featNameAr }), txtIn(l.name?.en || '', v => v.trim() ? setLm(l.id, { name: { en: v.trim() } }) : { err: 'nameEmpty' }, { w: '14rem', ph: P.featNameEn, dir: 'ltr' }),
    selIn(l.kind || 'pin', PLACE_KINDS.map(k => [k, P.kinds[k]]), v => { const r = setLm(l.id, { kind: v }); redraw(); return r; }),
    numIn(l.km, v => v >= 0 ? setLm(l.id, { km: v }) : { err: 'numBad' }, { w: '8rem', suffix: P.km }), numIn(l.min, v => v >= 0 ? setLm(l.id, { min: Math.round(v) }) : { err: 'numBad' }, { w: '8rem', suffix: P.min }),
    h('button.pill.sm.danger', { onclick: async () => { if (!await ask(P.placeDel, P.placeDelMsg(nm(l)), D.delete)) return; done(save({ landmarks: pr.landmarks.filter(y => y.id !== l.id) })); redraw(); } }, D.delete));
  const addPlace = () => formDlg(P.placeAdd, [{ key: 'ar', label: P.featNameAr }, { key: 'en', label: P.featNameEn, dir: 'ltr' }, { key: 'kind', label: P.placeKind, type: 'select', value: 'pin', options: PLACE_KINDS.map(k => ({ value: k, label: P.kinds[k] })) }, { key: 'km', label: P.km, type: 'number', value: 1 }, { key: 'min', label: P.min, type: 'number', value: 5 }],
    v => { if (!v.ar.trim() || !v.en.trim()) return D.errors.nameEmpty; if (!(v.km >= 0 && v.min >= 0)) return D.errors.numBad; const id = uid('lm'); const r = save({ landmarks: [...pr.landmarks, { id, kind: v.kind, x: 50, y: 50, km: v.km, min: Math.round(v.min), name: { ar: v.ar.trim(), en: v.en.trim() } }] }); if (r.err) return errMsg(r.err); selPlace = id; toast(D.saved); }, { okLabel: D.add });
  if (selPlace && !pr.landmarks.some(l => l.id === selPlace)) selPlace = null;
  const mapPick = h('div.mapbox', { onclick: e => { if (!selPlace) return; const r = e.currentTarget.getBoundingClientRect(); done(setLm(selPlace, { x: Math.round((e.clientX - r.left) / r.width * 1000) / 10, y: Math.round((e.clientY - r.top) / r.height * 1000) / 10 })); redraw(); } },
    h('div.mapimg2', { style: { backgroundImage: `url(${pr.mapImage || 'assets/photos/map.webp'})` } }),
    h('i.mpin', { style: { left: pr.mapPin.x + '%', top: pr.mapPin.y + '%' } }), ...pr.landmarks.map(l => h('i.mdot' + (l.id === selPlace ? '.on' : ''), { title: nm(l), style: { left: l.x + '%', top: l.y + '%' } })));

  const mapFile = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' }, onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const r = save({ mapImage: await shrink(f) }); r.err ? toast(errMsg(r.err), true) : toast(D.saved); redraw(); } catch (x) { toast(D.errors.badField, true); } } });

  /* ---- photos ---- */
  const fileIn = h('input', { type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' }, onchange: async e => { const files = [...e.target.files]; e.target.value = '';
    for (const f of files) { try { const r = addPhoto(user, await shrink(f)); if (r.err) { toast(errMsg(r.err), true); break; } toast(D.saved); } catch (x) { toast(D.errors.badField, true); } } } });
  const photo = p => h('div.phcard', {}, h('img', { src: p.src, alt: '', loading: 'lazy' }),
    h('button.star' + (p.home ? '.on' : ''), { title: p.home ? P.starOn : P.starOff, onclick: () => { const r = setPhotoHome(user, p.id, !p.home); r.err ? toast(errMsg(r.err), true) : null; } }, h('span', { html: icon('star') })),
    h('button.del', { onclick: async () => { if (!await ask(P.photoDel, P.photoDelMsg, D.delete)) return; const r = deletePhoto(user, p.id); r.err ? toast(errMsg(r.err), true) : toast(D.saved); } }, h('span', { html: icon('x') })));

  return h('div.cpage', {},
    h('div.card2', {}, fld(P.name, txtIn(pr.name, v => save({ name: v }), { w: '24rem' })),
      h('h4', {}, P.cur), h('div.plbody', {}, fld(P.curAr, txtIn(pr.currency.ar, v => save({ currency: { ...pr.currency, ar: v } }), { w: '10rem' })), fld(P.curEn, txtIn(pr.currency.en, v => save({ currency: { ...pr.currency, en: v } }), { w: '10rem' })))),
    h('div.card2', {}, h('h4', {}, P.plan), h('div.plbody', {}, fld(P.frontSide, selIn(pr.plan.frontSide, ['top', 'bottom', 'left', 'right'].map(k => [k, P.sides[k]]), v => save({ plan: { ...pr.plan, frontSide: v } })))),
      h('h4', {}, P.streetsT), h('div.sub.dim', {}, P.streetsHint),
      h('div.plbody', {}, [['front', P.streetFront], ['right', P.streetRight], ['left', P.streetLeft], ['back', P.streetBack]].map(([k, lb]) => h('div', {}, fld(lb + ' · ' + P.curAr, txtIn(pr.plan.streets[k].ar, v => save({ plan: { ...pr.plan, streets: { ...pr.plan.streets, [k]: { ...pr.plan.streets[k], ar: v } } } }), { w: '16rem' })), fld(lb + ' · ' + P.curEn, txtIn(pr.plan.streets[k].en, v => save({ plan: { ...pr.plan, streets: { ...pr.plan.streets, [k]: { ...pr.plan.streets[k], en: v } } } }), { w: '16rem', dir: 'ltr' }))))),
      h('h4', {}, P.northT), h('div.sub.dim', {}, P.northHint), northSetter(pr, save, P)),
    h('div.card2', {}, h('div.dt-bar', {}, h('h4', {}, P.feats), h('button.btn.primary.sm', { onclick: addFeat }, '+ ' + P.featAdd)), h('div.sub.dim', {}, P.featHint), pr.highlights.map(featRow)),
    h('div.card2', {}, h('div.dt-bar', {}, h('h4', {}, P.places), h('button.btn.primary.sm', { onclick: addPlace }, '+ ' + P.placeAdd)), pr.landmarks.map(placeRow), h('div.sub.dim', {}, P.mapUpHint), h('div', {}, h('button.btn.sm', { onclick: () => mapFile.click() }, P.mapUp), mapFile), h('div.sub.dim', {}, P.mapHint), mapPick),
    h('div.card2', {}, h('div.dt-bar', {}, h('h4', {}, P.photos), h('button.btn.primary.sm', { onclick: () => fileIn.click() }, '+ ' + P.photoAdd), fileIn), h('div.sub.dim', {}, P.photosHint), h('div.phgrid', {}, pr.photos.map(photo))),
  );
}
