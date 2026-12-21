import { h } from './dom.js';
import { t, getLang } from '../i18n.js';
import { state, data, plansOf } from '../store.js';
import { money } from '../core/format.js';
import { miniPlan, planThumb } from './planView.js';
import { compass } from './compass.js';
import { logQuote, discountPct } from '../data/db.js';
import { choiceDlg } from './dialog.js';
import { entryInfo, FREQ, orderedPicks, locLabel } from './planinfo.js';

const rowsData = () => state.shortlist.map(it => { const u = data.units[it.code]; return { u, ents: orderedPicks(plansOf(it.code)).map(e => entryInfo(u, e)) }; });
const planRows = i => { const T = t(), q = i.q;
  return [[T.total, money(q.total)]].concat(!q.cash ? [[T.downPay, `${money(q.down)} (${q.downPct}%)`],
    ...(i.extraText ? [[i.extraText, money(q.extraAmt)]] : []), ...(q.payments || []).map(x => [x.mode === 'every' ? `${x.name} × ${x.count} (${FREQ()[x.every]})` : (x.due ? `${x.name} (${x.due})` : x.name), money(x.each)]),
    ...(q.count ? [[`${T.installment} (${FREQ()[i.freq]})`, money(q.installment)], [T.instalments, T.nInst(q.count)]] : [[T.noInst, ''], ...(q.rest > 0 ? [[T.remaining, money(q.rest)]] : [])])] : []).concat(q.maint ? [[q.maint.due ? `${T.maint} (${q.maint.due})` : T.maint, money(q.maint.amt)]] : []); };
/** One unit's block: info table, then "Payment plans" title, then one bordered rectangle per plan. Shared by the sheet and the PDF. */
export function unitBlock(r, thumb, pdf = false) {
  const T = t(), u = r.u;
  const cp = compass(data.project.plan?.northDeg || 0, 'cl');
  return h('div.ub', {}, pdf ? h('div.uhd', {}, h('h4.num', {}, u.code), cp) : h('h4.num', {}, u.code), h('div.thw', {}, thumb, pdf ? null : cp),
    h('table.info', {}, [[T.floor, T.floorNames[u.floor]], [T.area, `${u.area} ${T.m2}`], [T.dims, `${u.dims[0]} × ${u.dims[1]} ${T.meter}`], [T.position, locLabel(u)], ...(discountPct(u.code) ? [[T.discBtn, `${discountPct(u.code)}%`]] : [])].map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, b)))),
    h('div.pt', {}, T.plansTitle),
    r.ents.map(i => h('div.ent-block', {}, h('div.en', {}, h('b', {}, i.name), h('span', {}, i.sub)),
      h('table', {}, planRows(i).map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, b)))))));
}

/* ---------- PDF (images of pages + link annotations: the list page links to each unit's page) ---------- */
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL(src, import.meta.url).href; s.onload = ok; s.onerror = no; document.head.append(s); });
export async function buildPdf() {
  if (!window.jspdf) await loadScript('../../vendor/jspdf.umd.min.js');
  if (!window.html2canvas) await loadScript('../../vendor/html2canvas.min.js');
  const T = t(), rows = rowsData(), W = 794, H = 1123, root = h('div.pdfroot', { dir: getLang() === 'ar' ? 'rtl' : 'ltr' }); document.body.append(root);
  const head = () => h('div.pdf-h', {}, h('span', {}, data.project.name), h('b', {}, T.comparison));
  const foot = () => h('div.pdf-f', { 'data-link': 'isales' }, 'iSALES');
  const pages = [];
  const link = rows.length > 1;
  if (link) {
    const list = h('div.pdfpage', {}, head(), h('div.pdf-sub', {}, T.toUnit),
      h('div.lrows', {}, rows.map((r, k) => h('div.lrow', { 'data-page': String(k + 2) }, h('b.num', {}, r.u.code), h('span', {}, `${T.floorNames[r.u.floor]} · ${r.u.area} ${T.m2} · ${r.u.dims[0]}×${r.u.dims[1]} · ${locLabel(r.u)}`),
        h('em', {}, r.ents.map(i => i.name).join(' · '))))));
    list.append(foot()); pages.push(list);
  }
  for (const r of rows) { const src = await planThumb(r.u), im = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
    // exact pixel box with the plan's own proportions (html2canvas ignores object-fit, which stretched the plan)
    const k = im ? Math.min(698 / im.naturalWidth, 380 / im.naturalHeight) : 1, img = h('img.thumb', { src, style: im ? { width: Math.round(im.naturalWidth * k) + 'px', height: Math.round(im.naturalHeight * k) + 'px' } : {} });
    pages.push(h('div.pdfpage', {}, head(), link ? h('div.back', { 'data-page': '1' }, '‹ ' + T.unitsList) : null, unitBlock(r, img, true), foot())); }
  root.append(...pages); await document.fonts?.ready; await new Promise(r => setTimeout(r, 150));
  const { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'px', format: [W, H], hotfixes: ['px_scaling'], compress: true });
  for (let k = 0; k < pages.length; k++) {
    const cv = await window.html2canvas(pages[k], { scale: 1.6, backgroundColor: '#ffffff', useCORS: true, logging: false });
    if (k) doc.addPage([W, H]); doc.addImage(cv.toDataURL('image/jpeg', .88), 'JPEG', 0, 0, W, H);
    const pr = pages[k].getBoundingClientRect();
    pages[k].querySelectorAll('[data-page]').forEach(el => { const r = el.getBoundingClientRect(); doc.link(r.left - pr.left, r.top - pr.top, r.width, r.height, { pageNumber: +el.dataset.page }); });
  }
  root.remove(); return doc.output('blob');
}

export function openComparison(channel) {
  const T = t(), rows = rowsData(), name = data.project.name, msg = T.sendMsg(name);
  const close = () => bg.remove();
  const toast = txt => { const e = h('div.toast', {}, txt); document.body.append(e); setTimeout(() => e.remove(), 2800); };
  const fname = `iSALES-${name.replace(/\s+/g, '-')}.pdf`;
  // Build the PDF as soon as the sheet opens, so that a tap on "send" is still a fresh user gesture when the share sheet opens
  // (browsers refuse to open it after a long wait: that was why e-mails with several units had no attachment).
  const ready = buildPdf().then(blob => ({ blob, file: new File([blob], fname, { type: 'application/pdf' }) })); ready.catch(() => {});
  const busy = { v: false };
  const fallback = (blob, kind) => { const a = h('a', { href: URL.createObjectURL(blob), download: fname }); document.body.append(a); a.click(); a.remove(); toast(T.pdfSaved);
    if (kind === 'wa') window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
    else location.href = `mailto:?subject=${encodeURIComponent(msg)}&body=${encodeURIComponent(msg + '\n\n' + T.attachNote(fname))}`; };
  // Computers: the browser can't attach the file to WhatsApp/mail by itself, so offer WhatsApp / e-mail / system share and save the PDF for attaching.
  const desktop = !matchMedia('(pointer:coarse)').matches;
  function pickDesktop() {
    choiceDlg(T.sendClient, [{ label: T.sendWa, value: 'wa', cls: 'teal' }, { label: T.sendEmail, value: 'mail' }, { label: T.sendOther, value: 'share' }], k => send(k));
  }
  async function send(kind) {
    if (busy.v) return; busy.v = true; const wait = h('div.toast', {}, T.preparing); document.body.append(wait);
    try {
      const { blob, file } = await ready;
      if (kind === 'wa' || kind === 'mail') fallback(blob, kind);
      else if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], text: msg, title: msg }); }
        catch (e) { if (e?.name === 'AbortError') throw e; fallback(blob, kind); }
      } else fallback(blob, kind);
      logQuote(data.user, rows.map(r => r.u), kind); // the manager's log + statistics
    } catch (e) { if (e?.name !== 'AbortError') toast(T.pdfFail); }
    wait.remove(); busy.v = false;
  }
  const bg = h('div.sheet-bg', { onclick: e => e.target === bg && close() },
    h('div.sheet', {}, h('header', {}, h('h3', {}, T.comparison), h('span.lg', {}, `iSALES · ${name}`)),
      h('div.cols', {}, rows.map(r => h('div.col', {}, unitBlock(r, miniPlan(r.u))))),
      h('footer', {}, h('button.b.g', { onclick: close }, T.close), h('button.b.t', { onclick: () => desktop ? pickDesktop() : send('share') }, T.sendClient))));
  document.body.append(bg);
}
