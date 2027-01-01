import { onTabReset } from './dashnav.js';
import { h, s } from '../dom.js';
import { tipHead, tools } from './layout.js';
import { trashBtn } from './actionmenu.js';
import { db, mode, PHOTO_MAX, isFixedPhoto, uploadedCount, autoCount, saveProject, isAdmin, isSuper, addPhoto, deletePhoto, setPhotoHome, movePhoto, reorderPhotos } from '../../data/db.js';
import { uploadImage } from '../../sync.js';
import { geometry } from '../../data/units-geometry.js';
import { compass } from '../compass.js';
import { icon } from '../icons.js';
import { dragSort } from './dragsort.js';
import { dt, errMsg } from './dt.js';
import { fld, numIn, txtIn, selIn, done } from './fields.js';
import { ask, formDlg, toast, askDelete } from '../dialog.js';
import { CURRENCIES } from '../../core/currency.js';
import { getLang } from '../../i18n.js';
import { col } from '../palette.js';

const CURS = CURRENCIES;
const uid = p => p + Math.random().toString(36).slice(2, 8);
const FEAT_ICONS = ['store', 'layers', 'wc', 'escalator', 'play', 'mosque', 'car', 'fountain', 'food', 'plaza', 'cinema', 'elevator', 'star', 'home', 'pin'], PLACE_KINDS = ['mosque', 'school', 'metro', 'hospital', 'club', 'pin'];
let selPlace = null;
onTabReset(() => { selPlace = null; });

/** The admin points the red needle at the real north on the ground-floor plan. The compass is then drawn on every floor plan and in client files. */
function northSetter(pr, save, P) {
  const g = geometry.G, [vx, vy, vw, vh] = g.view; let deg = pr.plan.northDeg || 0, drag = false;
  const SZ = 190, out = h('b.num', {}, deg + '°');
  const needle = s('g', {}), ticks = [...Array(36)].map((_, i) => { const a = i * 10 * Math.PI / 180, r1 = i % 9 === 0 ? 62 : 68, r2 = 74; return s('line', { x1: Math.sin(a) * r1, y1: -Math.cos(a) * r1, x2: Math.sin(a) * r2, y2: -Math.cos(a) * r2, stroke: col('--navy-a45'), 'stroke-width': i % 9 === 0 ? 2.4 : 1.2 }); });
  const paint = () => { needle.setAttribute('transform', `rotate(${deg})`); out.textContent = Math.round(deg) + '°'; };
  needle.append(s('path', { d: 'M0 -58 L11 0 L-11 0 Z', fill: col('--bad-2') }), s('path', { d: 'M0 58 L11 0 L-11 0 Z', fill: col('--compass-tail') }), s('circle', { r: 4.5, fill: col('--white'), stroke: col('--bad-2'), 'stroke-width': 2 }), s('circle', { cy: -58, r: 11, fill: col('--bad-a25'), stroke: col('--bad-2'), 'stroke-width': 1.5 }));
  const svg = s('svg', { viewBox: '-84 -84 168 168', class: 'ns-compass', width: SZ, height: SZ }, s('circle', { r: 76, fill: col('--white'), stroke: col('--gold-bright'), 'stroke-width': 2.5 }), ...ticks, needle);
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
  const btn = h('button.iconpick.bare', { type: 'button', onclick: e => { e.stopPropagation(); if (pop.isConnected) return close(); const r = btn.getBoundingClientRect();
    pop.style.top = Math.min(r.bottom + 6, innerHeight - 170) + 'px'; pop.style.left = Math.max(8, Math.min(r.left, innerWidth - 220)) + 'px'; document.body.append(pop); setTimeout(() => document.addEventListener('click', close, { once: true }), 0); } }, h('span.ic', { html: icon(cur) }));
  const close = () => pop.remove();
  const pop = h('div.iconpop', {}, FEAT_ICONS.map(k => h('button.iconopt' + (k === cur ? '.on' : ''), { type: 'button', onclick: () => { close(); onPick(k); }, html: icon(k) })));
  return btn;
}

/** Resize an uploaded image (max 3840px, never enlarged) and compress it to WebP (JPEG only if the browser can't encode WebP) before it is stored.
 *  Tries the best quality first and steps down only until the file is about 350 KB, so every photo stays sharp but light (one row in the database, one download per visitor). */
const MAX_SIDE = 3840, TARGET = 350 * 1024;
const STEPS = [[3840, .86], [3840, .78], [3840, .72], [3000, .76], [2560, .76], [2048, .78], [1920, .72]];
const loadImg = file => new Promise((ok, no) => { const img = new Image(), url = URL.createObjectURL(file); img.onload = () => { URL.revokeObjectURL(url); ok(img); }; img.onerror = () => { URL.revokeObjectURL(url); no(); }; img.src = url; });
const toBlob = (c, type, q) => new Promise(r => c.toBlob(r, type, q));
const compress = async file => {
  const img = await loadImg(file), long = Math.max(img.width, img.height); let best = null;
  for (const [side, q] of STEPS) {
    const k = Math.min(1, Math.min(side, MAX_SIDE) / long), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    let b = await toBlob(c, 'image/webp', q); if (!b || b.type !== 'image/webp') b = await toBlob(c, 'image/jpeg', Math.min(q, .8));
    if (!b) continue; if (!best || b.size < best.size) best = b; if (b.size <= TARGET) break;
  }
  if (!best) throw new Error('encode'); return best;
};
const blobUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
/** Compress, then store: on the server as an image row (returns its /img/<id> URL); without a server (local demo) as an embedded picture. */
const shrink = async (file, kind = 'photo') => {
  const b = await compress(file); if (!mode.server) return blobUrl(b);
  const r = await uploadImage(b, kind); if (r.err) throw Object.assign(new Error(r.err), { code: r.err }); return r.src;
};

/** Project info that feeds the tool: name, currency, north direction, mall features, nearby places, photos. Admin only. */
export function projectPage({ user, redraw }) {
  const D = dt(), P = D.pr, lang = getLang();
  if (!isAdmin(user)) return h('div.empty', {}, D.errors.denied);
  const pr = db.project, save = patch => { const r = saveProject(user, patch); if (r.err) { setTimeout(redraw, 0); return r; } return { msg: D.saved }; };
  const nm = x => x.name?.[lang] || x.name?.ar || '';
  const setHl = (id, patch) => save({ highlights: pr.highlights.map(x => x.id === id ? { ...x, ...patch, name: patch.name ? { ...x.name, ...patch.name } : x.name } : x) });
  const setLm = (id, patch) => save({ landmarks: pr.landmarks.map(x => x.id === id ? { ...x, ...patch, name: patch.name ? { ...x.name, ...patch.name } : x.name } : x) });

  /** A real table: the column titles on top, every value under its title, a sideways scroll for the rest, the row's actions in the last column. */
  const gridTable = (heads, rows, selId) => h('div.dt-wrap', {}, h('table.dt.ptab', {}, h('thead', {}, h('tr', {}, ...heads.map(t => h('th', {}, t)), h('th', {}))), h('tbody', {}, ...rows.map(([id, cells]) => h('tr' + (selId && selId === id ? '.selrow' : ''), {}, ...cells.map(c => h('td', {}, c)))))));
  /* ---- mall features ---- */
  const featRow = x => [iconPick(x.icon, v => { done(setHl(x.id, { icon: v })); redraw(); }),
    txtIn(x.name?.ar || '', v => v.trim() ? setHl(x.id, { name: { ar: v.trim() } }) : { err: 'nameEmpty' }, { w: '15rem', ph: P.featNameAr }), txtIn(x.name?.en || '', v => v.trim() ? setHl(x.id, { name: { en: v.trim() } }) : { err: 'nameEmpty' }, { w: '15rem', ph: P.featNameEn, dir: 'ltr' }),
    numIn(x.id === 'units' && !x.manual ? autoCount(x.id) : x.n, v => v >= 0 ? setHl(x.id, x.id === 'units' ? { n: Math.round(v), manual: true } : { n: Math.round(v) }) : { err: 'numBad' }, { w: '9rem' }),
    trashBtn({ what: nm(x), title: P.featDel, msg: P.featDelMsg(nm(x)), run: () => { done(save({ highlights: pr.highlights.filter(y => y.id !== x.id) })); redraw(); } })];
  const addFeat = () => formDlg(P.featAdd, [{ key: 'ar', label: P.featNameAr }, { key: 'en', label: P.featNameEn, dir: 'ltr' }, { key: 'n', label: P.featN, type: 'number', value: 1 }, ],
    v => { if (!v.ar.trim() || !v.en.trim()) return D.errors.nameEmpty; if (!(v.n >= 0)) return D.errors.numBad; const r = save({ highlights: [...pr.highlights, { id: uid('f'), icon: 'star', n: Math.round(v.n), name: { ar: v.ar.trim(), en: v.en.trim() } }] }); if (r.err) return errMsg(r.err); toast(D.saved); }, { okLabel: D.add });

  /* ---- nearby places ---- */
  const placeRow = l => [h('button.pill.sm' + (selPlace === l.id ? '.on' : ''), { onclick: () => { selPlace = l.id; redraw(); } }, '◎'),
    txtIn(l.name?.ar || '', v => v.trim() ? setLm(l.id, { name: { ar: v.trim() } }) : { err: 'nameEmpty' }, { w: '14rem', ph: P.featNameAr }), txtIn(l.name?.en || '', v => v.trim() ? setLm(l.id, { name: { en: v.trim() } }) : { err: 'nameEmpty' }, { w: '14rem', ph: P.featNameEn, dir: 'ltr' }),
    txtIn(l.type ?? P.kinds[l.kind || 'pin'] ?? '', v => setLm(l.id, { type: v.trim() }), { w: '12rem', ph: P.placeKind }),
    numIn(l.km, v => v >= 0 ? setLm(l.id, { km: v }) : { err: 'numBad' }, { w: '8rem', suffix: P.km }), numIn(l.min, v => v >= 0 ? setLm(l.id, { min: Math.round(v) }) : { err: 'numBad' }, { w: '8rem', suffix: P.min }),
    trashBtn({ what: nm(l), title: P.placeDel, msg: P.placeDelMsg(nm(l)), run: () => { done(save({ landmarks: pr.landmarks.filter(y => y.id !== l.id) })); redraw(); } })];
  const addPlace = () => formDlg(P.placeAdd, [{ key: 'ar', label: P.featNameAr }, { key: 'en', label: P.featNameEn, dir: 'ltr' }, { key: 'type', label: P.placeKind, type: 'text', value: '' }, { key: 'km', label: P.km, type: 'number', value: 1 }, { key: 'min', label: P.min, type: 'number', value: 5 }],
    v => { if (!v.ar.trim() || !v.en.trim()) return D.errors.nameEmpty; if (!(v.km >= 0 && v.min >= 0)) return D.errors.numBad; const id = uid('lm'); const r = save({ landmarks: [...pr.landmarks, { id, kind: 'pin', type: String(v.type || '').trim(), x: 50, y: 50, km: v.km, min: Math.round(v.min), name: { ar: v.ar.trim(), en: v.en.trim() } }] }); if (r.err) return errMsg(r.err); selPlace = id; toast(D.saved); }, { okLabel: D.add });
  if (selPlace && !pr.landmarks.some(l => l.id === selPlace)) selPlace = null;
  const mapPick = h('div.mapbox', { onclick: e => { if (!selPlace) return; const r = e.currentTarget.getBoundingClientRect(); done(setLm(selPlace, { x: Math.round((e.clientX - r.left) / r.width * 1000) / 10, y: Math.round((e.clientY - r.top) / r.height * 1000) / 10 })); redraw(); } },
    h('div.mapimg2', { style: { backgroundImage: `url(${pr.mapImage || 'assets/photos/map.webp'})` } }),
    h('i.mpin', { style: { left: pr.mapPin.x + '%', top: pr.mapPin.y + '%' } }), ...pr.landmarks.map(l => h('i.mdot' + (l.id === selPlace ? '.on' : ''), { title: nm(l), style: { left: l.x + '%', top: l.y + '%' } })));

  const mapFile = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' }, onchange: async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const r = save({ mapImage: await shrink(f, 'map') }); r.err ? toast(errMsg(r.err), true) : toast(D.saved); redraw(); } catch (x) { toast(errMsg(x.code || 'badField'), true); } } });

  /* ---- photos ---- */
  const fileIn = h('input', { type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' }, onchange: async e => { const files = [...e.target.files]; e.target.value = '';
    for (const f of files) { if (uploadedCount() >= PHOTO_MAX) { toast(errMsg('photoLimit'), true); break; }
      try { const r = addPhoto(user, await shrink(f)); if (r.err) { toast(errMsg(r.err), true); break; } toast(D.saved); } catch (x) { toast(errMsg(x.code || 'badField'), true); if (x.code === 'photoLimit' || x.code === 'photoTotal') break; } } } });
  const photo = (p, i, all) => h('div.phcard', { 'data-id': p.id }, h('img', { src: p.src, alt: '', loading: 'lazy', draggable: 'false' }), h('button.dgrip', { type: 'button', title: P.drag, 'aria-label': P.drag, html: icon('grip') }),
    i > 0 ? h('button.mv.prev', { title: P.photoPrev, 'aria-label': P.photoPrev, onclick: () => movePhoto(user, p.id, -1) }, '‹') : null, i < all.length - 1 ? h('button.mv.next', { title: P.photoNext, 'aria-label': P.photoNext, onclick: () => movePhoto(user, p.id, 1) }, '›') : null,
    h('button.star' + (p.home ? '.on' : ''), { title: p.home ? P.starOn : P.starOff, 'aria-label': p.home ? P.starOn : P.starOff, onclick: () => { const r = setPhotoHome(user, p.id, !p.home); r.err ? toast(errMsg(r.err), true) : null; } }, h('span', { html: icon('star') })),
    isFixedPhoto(p) ? null : h('button.del', { onclick: async () => { if (!await askDelete('', P.photoDel, P.photoDelMsg)) return; const r = deletePhoto(user, p.id); r.err ? toast(errMsg(r.err), true) : toast(D.saved); } }, h('span', { html: icon('x') })));

  return h('div.cpage', {},
    h('div.card2', {}, h('h4', {}, dt().tabs.project), fld(P.name, txtIn(pr.name, v => save({ name: v }), { w: '24rem' })),
      h('h4', {}, P.cur), h('div.plbody', {}, fld(P.cur, selIn(CURS.some(c => c.en === pr.currency.en) ? pr.currency.en : '_', [...(CURS.some(c => c.en === pr.currency.en) ? [] : [['_', `${pr.currency.ar} (${pr.currency.en})`]]), ...CURS.map(c => [c.en, getLang() === 'en' ? `${c.name} (${c.en})` : `${c.ar} (${c.en})`])], v => { const c = CURS.find(x => x.en === v); return c ? save({ currency: { ar: c.ar, en: c.en } }) : undefined; })))),
    h('div.card2', {}, h('h4', {}, P.plan), h('div.plbody', {}, fld(P.frontSide, selIn(pr.plan.frontSide, ['top', 'bottom', 'left', 'right'].map(k => [k, P.sides[k]]), v => save({ plan: { ...pr.plan, frontSide: v } })))),
      tipHead('h4', P.streetsT, P.streetsHint),
      h('div.plbody', {}, [['front', P.streetFront], ['right', P.streetRight], ['left', P.streetLeft], ['back', P.streetBack]].map(([k, lb]) => h('div', {}, fld(lb + ' · ' + P.curAr, txtIn(pr.plan.streets[k].ar, v => save({ plan: { ...pr.plan, streets: { ...pr.plan.streets, [k]: { ...pr.plan.streets[k], ar: v } } } }), { w: '16rem' })), fld(lb + ' · ' + P.curEn, txtIn(pr.plan.streets[k].en, v => save({ plan: { ...pr.plan, streets: { ...pr.plan.streets, [k]: { ...pr.plan.streets[k], en: v } } } }), { w: '16rem', dir: 'ltr' }))))),
      ...(isSuper(user) ? [tipHead('h4', P.northT, P.northHint), northSetter(pr, save, P)] : [])),
    h('div.card2', {}, tipHead('h4', P.feats, P.featHint, tools(h('button.btn.primary.sm', { onclick: addFeat }, '+ ' + P.featAdd))), gridTable([P.icon, P.featNameAr, P.featNameEn, P.featCount], pr.highlights.map(x => [x.id, featRow(x)]))),
    h('div.card2', {}, tipHead('h4', P.places, P.mapUpHint, tools(h('button.btn.primary.sm', { onclick: addPlace }, '+ ' + P.placeAdd))), gridTable(['', ...P.placeCols], pr.landmarks.map(l => [l.id, placeRow(l)]), selPlace), h('div.acts.end', {}, h('button.btn.sm', { onclick: () => mapFile.click() }, P.mapUp), mapFile), h('div.sub.dim', {}, P.mapHint), mapPick),
    h('div.card2', {}, tipHead('h4', P.photos, P.photosHint, tools([h('button.btn.primary.sm', { onclick: () => fileIn.click() }, '+ ' + P.photoAdd), fileIn])), h('div.sub.dim', {}, P.photoCount(uploadedCount(), PHOTO_MAX)), (() => { const g = h('div.phgrid', {}, pr.photos.map(photo)); dragSort(g, { item: '.phcard', handle: '.dgrip', onDrop: ids => { const r = reorderPhotos(user, ids); r.err ? toast(errMsg(r.err), true) : null; } }); return g; })()),
  );
}
