import { h } from './dom.js';
import { t, getLang } from '../i18n.js';
import { state, data, plansOf } from '../store.js';
import { miniPlan, planThumb } from './planView.js';
import { logQuote, discountPct, mode, db } from '../data/db.js';
import { entryInfo, orderedPicks, locLabel } from './planinfo.js';
import { unitBlock, buildPdf } from '../share/doc.js';
import { planSig } from '../share/calc.js';
import { createShare, setShareChannel, flush } from '../sync.js';
import { choiceDlg, notice } from './dialog.js';
import { whatsappUrl, phoneValid } from './phone.js';

const rowsData = () => state.shortlist.map(it => { const u = data.units[it.code]; return { u, ents: orderedPicks(plansOf(it.code)).map(e => entryInfo(u, e)) }; });
const ctx = () => ({ name: data.project.name, northDeg: data.project.plan?.northDeg || 0, locLabel, discPct: discountPct, thumb: planThumb });
/** What the server keeps for a link: the choice + the values at send time (so the page can tell the client what changed later). */
function sharePayload(client) {
  const items = [], snap = {}, snapPlans = {};
  for (const it of state.shortlist) {
    const u = data.units[it.code], picks = orderedPicks(plansOf(it.code)), totals = {};
    for (const e of picks) { const i = entryInfo(u, e); totals[e.id] = i.q.total; if (e.id !== 'custom') { const p = data.project.plans.find(x => x.id === e.id); if (p) snapPlans[e.id] = planSig(p); } }
    items.push({ code: it.code, disc: discountPct(it.code), picks }); snap[it.code] = { status: u.status, area: u.area, dims: u.dims, totals };
  }
  return { lang: getLang(), items, snap, snapPlans, client };
}
export function openComparison() {
  const T = t(), rows = rowsData(), name = data.project.name, msg = T.sendMsg(name), c = ctx();
  const close = () => bg.remove();
  const toast = txt => { const e = h('div.toast', {}, txt); document.body.append(e); setTimeout(() => e.remove(), 2800); };
  const busy = { v: false };
  // Old way (no server / offline): a PDF file shared through the device
  async function sendPdf() {
    const fname = `iSALES-${name.replace(/\s+/g, '-')}.pdf`, blob = await buildPdf(rows, c), file = new File([blob], fname, { type: 'application/pdf' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text: msg, title: msg }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    const a = h('a', { href: URL.createObjectURL(blob), download: fname }); document.body.append(a); a.click(); a.remove(); toast(T.pdfSaved);
    location.href = `mailto:?subject=${encodeURIComponent(msg)}&body=${encodeURIComponent(msg + '\n\n' + T.attachNote(fname))}`;
  }
  const cf = { meeting: '' };
  const srcSel = h('select.cin.csrc', { 'aria-label': T.cSource }, h('option', { value: '' }, T.cSource + ': ' + T.cNone), ...(db.project.clientSources || []).map(x => h('option', { value: x.id }, x[getLang() === 'en' ? 'en' : 'ar'] || x.ar)));
  const nameIn = h('input.cin', { type: 'text', placeholder: T.cName, autocomplete: 'off', maxlength: 120 }), phoneIn = h('input.cin', { type: 'tel', inputmode: 'tel', dir: 'ltr', placeholder: T.cPhone, autocomplete: 'off', maxlength: 30 });
  const meetBtns = [['office', T.cOffice], ['phone', T.cOnPhone]].map(([k, l]) => h('button.cm', { type: 'button', onclick: () => { cf.meeting = cf.meeting === k ? '' : k; meetBtns.forEach((b, i) => b.classList.toggle('on', cf.meeting === ['office', 'phone'][i])); } }, l));
  async function send() {
    if (busy.v) return;
    const client = { name: nameIn.value.trim(), phone: phoneIn.value.trim(), meeting: cf.meeting, source: srcSel.value };
    if (client.phone && !phoneValid(client.phone)) { toast(T.cBadPhone); return; } busy.v = true; const wait = h('div.toast', {}, T.creatingLink); document.body.append(wait);
    try {
      let r = null;
      if (mode.server) { await flush().catch(() => {}); r = await createShare(sharePayload(client)); }
      wait.remove();
      if (!r || r.status === 0) { const w2 = h('div.toast', {}, T.preparing); document.body.append(w2); try { await sendPdf(); logQuote(data.user, rows.map(x => x.u), 'share'); } catch (e) { if (e?.name !== 'AbortError') toast(T.pdfFail); } w2.remove(); }
      else if (r.err) toast(T.linkFail);
      else {
        const body = T.shareMsg(name, rows.length, r.url, data.user?.name || ''), text = client.name ? T.cHello(client.name) + '\n' + body.split('\n').slice(1).join('\n') : body;
        if (r.dup?.owner) notice(T.dupTitle, T.cDup(r.dup.name || '—', r.dup.owner));
        const done = ch => { setShareChannel(r.id, ch); logQuote(data.user, rows.map(x => x.u), ch === 'mail' ? 'mail' : 'share'); };
        choiceDlg(T.shareVia, [
          { label: 'WhatsApp', value: 'wa', cls: 'primary' }, { label: 'Email', value: 'mail' },
          ...(navigator.share ? [{ label: T.viaOther, value: 'other' }] : []), { label: T.copyLink, value: 'copy' }], v => {
          done(v);
          if (v === 'wa') window.open(client.phone ? whatsappUrl(client.phone, text) : 'https://wa.me/?text=' + encodeURIComponent(text), '_blank');
          else if (v === 'mail') location.href = `mailto:?subject=${encodeURIComponent(msg)}&body=${encodeURIComponent(text)}`;
          else if (v === 'other') navigator.share({ title: msg, text }).catch(() => {});
          else navigator.clipboard?.writeText(r.url).then(() => toast(T.linkCopied), () => prompt('', r.url));
        });
      }
    } catch (e) { wait.remove(); toast(T.linkFail); }
    busy.v = false;
  }
  const bg = h('div.sheet-bg', { onclick: e => e.target === bg && close() },
    h('div.sheet', {}, h('header', {}, h('button.sheet-x', { onclick: close, 'aria-label': 'close', html: '✕' }), h('h3', {}, T.comparison), h('span.lg', {}, `iSALES · ${name}`)),
      h('div.cols', {}, rows.map(r => h('div.col', {}, unitBlock(r, miniPlan(r.u), false, c)))),
      h('footer', {}, h('div.cform', {}, h('span.cl', {}, T.cClient), nameIn, phoneIn, srcSel, h('div.cms', {}, meetBtns)), h('button.b.g', { onclick: close }, T.close), h('button.b.t', { onclick: send }, T.sendClient))));
  document.body.append(bg);
}
