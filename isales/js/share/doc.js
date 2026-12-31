// The client file: one unit block (info table + one rectangle per payment plan) and the PDF built from those blocks.
// Pure: everything comes from `ctx` = { name, northDeg, locLabel(u), discPct(code), thumb(u) -> Promise<dataURL> } so the app and the client web page both use it.
import { h } from '../ui/dom.js';
import { t, getLang } from '../i18n.js';
import { money } from '../core/format.js';
import { planRows } from '../core/planrows.js';
import { compass } from '../ui/compass.js';
import { col } from '../ui/palette.js';

/** One unit's block: info table, then "Payment plans" title, then one bordered rectangle per plan. Shared by the sheet and the PDF. */
export function unitBlock(r, thumb, pdf, ctx) {
  const T = t(), u = r.u;
  const cp = compass(ctx.northDeg || 0, 'cl');
  return h('div.ub', {}, pdf ? h('div.uhd', {}, h('h4.num', {}, u.code), cp) : h('h4.num', {}, u.code), h('div.thw', {}, thumb, pdf ? null : cp),
    h('table.info', {}, [[T.floor, T.floorNames[u.floor]], [T.area, `${u.area} ${T.m2}`], [T.dims, `${u.dims[0]} × ${u.dims[1]} ${T.meter}`], [T.position, ctx.locLabel(u)], ...(ctx.discPct(u.code) ? [[T.discBtn, `${ctx.discPct(u.code)}%`]] : [])].map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, b)))),
    h('div.pt', {}, T.plansTitle),
    r.ents.map(i => h('div.ent-block', {}, h('div.en', {}, h('b', {}, i.name), h('span', {}, i.sub)),
      h('table', {}, planRows(i).map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, b)))))));
}

/* ---------- PDF (images of pages + link annotations: the list page links to each unit's page) ---------- */
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL(src, import.meta.url).href; s.onload = ok; s.onerror = no; document.head.append(s); });
export async function buildPdf(rows, ctx) {
  if (!window.jspdf) await loadScript('../../vendor/jspdf.umd.min.js');
  if (!window.html2canvas) await loadScript('../../vendor/html2canvas.min.js');
  const T = t(), W = 794, H = 1123, root = h('div.pdfroot', { dir: getLang() === 'ar' ? 'rtl' : 'ltr' }); document.body.append(root);
  const head = () => h('div.pdf-h', {}, h('span', {}, ctx.name), h('b', {}, T.comparison));
  const foot = () => h('div.pdf-f', { 'data-link': 'isales' }, 'iSALES');
  const pages = [], LIM = H - 78; // content must end above the footer
  await document.fonts?.ready;
  const link = rows.length > 1, add = pg => { root.append(pg); pages.push(pg); return pg; };
  const bottom = (pg, el) => el.getBoundingClientRect().bottom - pg.getBoundingClientRect().top;
  const rowEls = [];
  if (link) {
    const mk = (r, k) => h('div.lrow', { 'data-unit': String(k) }, h('b.num', {}, r.u.code), h('span.linfo', {}, `${T.floorNames[r.u.floor]} · ${r.u.area} ${T.m2} · ${r.u.dims[0]}×${r.u.dims[1]} · ${ctx.locLabel(r.u)}`),
      h('div.lplans', {}, r.ents.map(i => h('div', {}, h('span', {}, `${i.name}${i.sub ? ' · ' + i.sub : ''}`), h('b.num', {}, money(i.q.total))))));
    let pg = add(h('div.pdfpage', {}, head(), h('div.pdf-sub', {}, T.toUnit), h('div.lrows'), foot())), host = pg.querySelector('.lrows');
    rows.forEach((r, k) => { const el = mk(r, k); host.append(el);
      if (bottom(pg, el) > LIM && host.children.length > 1) { el.remove(); pg = add(h('div.pdfpage', {}, head(), h('div.lrows'), foot())); host = pg.querySelector('.lrows'); host.append(el); }
      rowEls.push(el); });
  }
  const startPage = [];
  for (let k = 0; k < rows.length; k++) { const r = rows[k];
    const src = await ctx.thumb(r.u), im = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
    // exact pixel box with the plan's own proportions (html2canvas ignores object-fit, which stretched the plan)
    const f = im ? Math.min(698 / im.naturalWidth, 340 / im.naturalHeight) : 1, img = h('img.thumb', { src, style: im ? { width: Math.round(im.naturalWidth * f) + 'px', height: Math.round(im.naturalHeight * f) + 'px' } : {} });
    let pg = add(h('div.pdfpage', {}, head(), link ? h('div.back', { 'data-page': '1' }, '‹ ' + T.unitsList) : null, unitBlock(r, img, true, ctx), foot()));
    startPage[k] = pages.length;
    // payment plans that don't fit continue on the next page (never cut)
    let host = pg.querySelector('.ub'); const blocks = [...host.querySelectorAll('.ent-block')]; blocks.forEach(x => x.remove());
    for (const bl of blocks) { host.append(bl);
      if (bottom(pg, bl) > LIM && host.querySelectorAll('.ent-block').length > 1) { bl.remove(); pg = add(h('div.pdfpage', {}, head(), h('div.ub', {}, h('h4.num', {}, `${r.u.code} · ${T.plansTitle}`)), foot())); host = pg.querySelector('.ub'); host.append(bl); } } }
  rowEls.forEach(el => { el.dataset.page = String(startPage[+el.dataset.unit]); });
  await new Promise(r => setTimeout(r, 150));
  const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'px', format: [W, H], hotfixes: ['px_scaling'], compress: true });
  for (let k = 0; k < pages.length; k++) {
    const cv = await window.html2canvas(pages[k], { scale: 1.6, backgroundColor: col('--white'), useCORS: true, logging: false });
    if (k) doc.addPage([W, H]); doc.addImage(cv.toDataURL('image/jpeg', .88), 'JPEG', 0, 0, W, H);
    const pr = pages[k].getBoundingClientRect();
    pages[k].querySelectorAll('[data-page]').forEach(el => { const r = el.getBoundingClientRect(); doc.link(r.left - pr.left, r.top - pr.top, r.width, r.height, { pageNumber: +el.dataset.page }); });
  }
  root.remove(); return doc.output('blob');
}

