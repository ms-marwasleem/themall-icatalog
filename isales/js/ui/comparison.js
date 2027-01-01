import { trackKeyboard } from './keyboard.js';
import { h } from './dom.js';
import { t, getLang } from '../i18n.js';
import { state, data, plansOf } from '../store.js';
import { miniPlan, planThumb } from './planView.js';
import { logQuote, discountPct, mode, db } from '../data/db.js';
import { entryInfo, orderedPicks, locLabel } from './planinfo.js';
import { unitBlock, buildPdf } from '../share/doc.js';
import { planSig } from '../share/calc.js';
import { createShare, setShareChannel, flush, api } from '../sync.js';
import { choiceDlg, notice } from './dialog.js';
import { norm } from '../core/text.js';
import { effStatus } from '../data/db.js';
import { quoteTpl, fillQuote } from '../core/templates.js';
import { whatsappUrl, phoneValid, emailValid, digits, cleanPhoneInput, cleanEmailInput } from './phone.js';

const rowsData = () => state.shortlist.map(it => { const u = data.units[it.code]; return { u, ents: orderedPicks(plansOf(it.code)).map(e => entryInfo(u, e)) }; });
const ctx = () => ({ name: data.project.name, northDeg: data.project.plan?.northDeg || 0, locLabel, discPct: discountPct, thumb: planThumb });
/** What the server keeps for a link: the choice + the values at send time (so the page can tell the client what changed later). */
function sharePayload(client) {
  const items = [], snap = {}, snapPlans = {};
  for (const it of state.shortlist) {
    const u = data.units[it.code], picks = orderedPicks(plansOf(it.code)), totals = {};
    for (const e of picks) { const i = entryInfo(u, e); totals[e.id] = i.q.total; if (e.id !== 'custom') { const p = data.project.plans.find(x => x.id === e.id); if (p) snapPlans[e.id] = planSig(p); } }
    items.push({ code: it.code, disc: discountPct(it.code), picks }); snap[it.code] = { status: effStatus(u), area: u.area, dims: u.dims, totals };
  }
  return { lang: getLang(), items, snap, snapPlans, client };
}
export function openComparison() {
  const T = t(), rows = rowsData(), name = data.project.name, msg = T.sendMsg(name), c = ctx();
  const vv = window.visualViewport, fit = () => { if (!vv || !bg.isConnected) return; bg.style.inset = 'auto'; bg.style.top = vv.offsetTop + 'px'; bg.style.left = vv.offsetLeft + 'px'; bg.style.width = vv.width + 'px'; bg.style.height = vv.height + 'px'; const a = document.activeElement; if (a && bg.contains(a) && /INPUT|TEXTAREA/.test(a.tagName)) a.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  const close = () => { vv?.removeEventListener('resize', fit); vv?.removeEventListener('scroll', fit); bg.remove(); };
  const toast = txt => { const e = h('div.toast', {}, txt); document.body.append(e); setTimeout(() => e.remove(), 2800); };
  const busy = { v: false };
  // Old way (no server / offline): a PDF file shared through the device
  async function sendPdf() {
    const fname = `iSALES-${name.replace(/\s+/g, '-')}.pdf`, blob = await buildPdf(rows, c), file = new File([blob], fname, { type: 'application/pdf' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text: msg, title: msg }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
    const a = h('a', { href: URL.createObjectURL(blob), download: fname }); document.body.append(a); a.click(); a.remove(); toast(T.pdfSaved);
    location.href = `mailto:?subject=${encodeURIComponent(msg)}&body=${encodeURIComponent(msg + '\n\n' + T.attachNote(fname))}`;
  }
  const cf = { meeting: '', source: '' }, en = getLang() === 'en';
  const nameIn = h('input.cin', { type: 'text', placeholder: T.cName, autocomplete: 'off', maxlength: 120 }), phoneIn = h('input.cin', { type: 'tel', inputmode: 'tel', dir: 'ltr', placeholder: T.cPhone, autocomplete: 'off', maxlength: 30 }), emailIn = h('input.cin', { type: 'email', inputmode: 'email', dir: 'ltr', placeholder: T.cEmail, autocomplete: 'off', maxlength: 120 });
  const pickBtn = navigator.contacts?.select ? h('button.cck', { type: 'button', onclick: async () => { try { const [p] = await navigator.contacts.select(['name', 'tel', 'email'], { multiple: false }); if (!p) return; if (p.name?.[0]) nameIn.value = p.name[0]; if (p.tel?.[0]) phoneIn.value = p.tel[0]; if (p.email?.[0]) emailIn.value = p.email[0]; phoneIn.dispatchEvent(new Event('input')); } catch (e) {} } }, T.cPick) : null;
  const found = h('div.cfound'), pick = (arr, key, val, btns) => { arr[key] = arr[key] === val ? '' : val; btns.forEach(b => b.classList.toggle('on', b.dataset.v === arr[key])); };
  const srcBtns = (db.project.clientSources || []).map(x => h('button.cck', { type: 'button', 'data-v': x.id, role: 'checkbox', onclick: () => pick(cf, 'source', x.id, srcBtns) }, h('i'), x[en ? 'en' : 'ar'] || x.ar));
  const meetKeys = ['office', 'phone'], meetBtns = [[meetKeys[0], T.cOffice], [meetKeys[1], T.cOnPhone]].map(([k, l]) => h('button.cck', { type: 'button', 'data-v': k, role: 'checkbox', onclick: () => pick(cf, 'meeting', k, meetBtns) }, h('i'), l));
  // A phone number that is already registered shows its client name at once (no duplicate record).
  // Typing in ANY of the three boxes (name, phone, email) filters the saved clients; picking one fills all three.
  const sugs = { name: h('div.csug'), phone: h('div.csug'), email: h('div.csug') }; let names = null, namesAt = 0;
  const loadNames = async () => { if (!mode.server || (names && Date.now() - namesAt < 60000)) return; const r = await api('/client/names', undefined, 'GET'); if (r.names) { names = r.names; namesAt = Date.now(); } };
  const phonesOf = n => n.phones?.length ? n.phones : [n.phone].filter(Boolean);
  const showSug = f => { const box = sugs[f]; box.replaceChildren(); box.classList.remove('on'); if (!names) return;
    const raw = f === 'name' ? nameIn.value : f === 'phone' ? phoneIn.value : emailIn.value, q = f === 'phone' ? digits(raw) : norm(raw); if (!q || (f === 'phone' && q.length < 2)) return;
    const ok = n => f === 'name' ? norm(n.name).includes(q) : f === 'phone' ? phonesOf(n).some(p => digits(p).includes(q)) : (n.emails || []).some(e => norm(e).includes(q));
    const seen = new Set(), hits = names.filter(n => ok(n) && !seen.has(n.name + '|' + (phonesOf(n)[0] || '')) && seen.add(n.name + '|' + (phonesOf(n)[0] || ''))).slice(0, 8); if (!hits.length) return;
    box.append(...hits.map(n => h('button.cs', { type: 'button', onmousedown: e => e.preventDefault(), onclick: () => { nameIn.value = n.name; phoneIn.value = phonesOf(n)[0] || ''; emailIn.value = n.emails?.[0] || ''; Object.values(sugs).forEach(x => x.classList.remove('on')); filledKey = ''; look(); } }, h('b', {}, n.name), h('small', {}, [phonesOf(n)[0], n.emails?.[0]].filter(Boolean).join(' · '))))); box.classList.add('on'); };
  for (const [f, el] of [['name', nameIn], ['phone', phoneIn], ['email', emailIn]]) {
    const run = () => loadNames().then(() => showSug(f)); el.addEventListener('focus', run); el.addEventListener('input', run);
    el.addEventListener('blur', () => setTimeout(() => sugs[f].classList.remove('on'), 200)); }
  phoneIn.addEventListener('input', () => { const c = cleanPhoneInput(phoneIn.value); if (c !== phoneIn.value) phoneIn.value = c; });
  emailIn.addEventListener('input', () => { const c = cleanEmailInput(emailIn.value); if (c !== emailIn.value) emailIn.value = c; });
  let lookT = 0, lookSeq = 0, filledKey = '';
  const look = () => { clearTimeout(lookT); found.textContent = ''; found.className = 'cfound'; const v = phoneIn.value.trim(), em = emailIn.value.trim(), seq = ++lookSeq;
    if (!mode.server || (digits(v).length < 7 && !emailValid(em))) return;
    lookT = setTimeout(async () => { const r = await api('/client/lookup?phone=' + encodeURIComponent(v) + '&email=' + encodeURIComponent(em), undefined, 'GET'); if (seq !== lookSeq) return; if (!r.found) { filledKey = ''; return; }
      // Registered client: fill name / email / source / meeting with the saved values (once per client, so later edits are kept).
      const key = (r.name || '') + '|' + (r.phones?.[0] || '') + '|' + (r.emails?.[0] || '');
      if (key !== filledKey) { filledKey = key;
        if (r.name) nameIn.value = r.name; if (!phoneIn.value.trim() && r.phones?.[0]) phoneIn.value = r.phones[0];
        if (r.emails?.length && !r.emails.some(x => x.toLowerCase() === emailIn.value.trim().toLowerCase())) emailIn.value = r.emails[0];
        if (r.source && cf.source !== r.source) pick(cf, 'source', r.source, srcBtns); if (r.meeting && cf.meeting !== r.meeting) pick(cf, 'meeting', r.meeting, meetBtns); }
      found.textContent = (r.mine ? T.cFoundMine : T.cFoundOther(r.owner)) + (r.name ? ' · ' + r.name : ''); found.className = 'cfound on'; }, 350); };
  phoneIn.addEventListener('input', look); emailIn.addEventListener('input', look);
  async function send() {
    if (busy.v) return;
    const client = { name: nameIn.value.trim(), phone: phoneIn.value.trim(), email: emailIn.value.trim(), meeting: cf.meeting, source: cf.source };
    if (!client.name) { toast(T.cReqName); nameIn.focus(); return; } if (!client.phone && !client.email) { toast(T.cNeedContact); return; }
    if (client.email && !emailValid(client.email)) { toast(T.cBadEmail); return; }
    const R = db.project.clientRequired || {}, miss = [['source', T.cSource, client.source], ['meeting', T.cMeeting, client.meeting]].find(([k, , v]) => R[k] && !v);
    if (miss) { toast(T.cReq(miss[1])); return; }
    if (client.phone && !phoneValid(client.phone)) { toast(T.cBadPhone); return; } busy.v = true; const wait = h('div.toast', {}, T.creatingLink); document.body.append(wait);
    try {
      let r = null;
      if (mode.server) { await flush().catch(() => {}); r = await createShare(sharePayload(client)); }
      wait.remove();
      if (!r || r.status === 0) { const w2 = h('div.toast', {}, T.preparing); document.body.append(w2); try { await sendPdf(); logQuote(data.user, rows.map(x => x.u), 'share'); } catch (e) { if (e?.name !== 'AbortError') toast(T.pdfFail); } w2.remove(); }
      else if (r.err) toast(T.linkFail);
      else {
        const body = T.shareMsg(name, rows.length, r.url, data.user?.name || ''), text = client.name ? T.cHello(client.name) + '\n' + body.split('\n').slice(1).join('\n') : body;
        const cnt = rows.length + ' ' + (en ? (rows.length === 1 ? 'unit' : 'units') : (rows.length >= 3 && rows.length <= 10 ? 'وحدات' : 'وحدة')), cust = k => { const q = quoteTpl(data.user, k, getLang()); return q ? fillQuote(q, { name: client.name || '', project: name, count: cnt, link: r.url, employee: data.user?.name || '' }) : null; }, textWa = cust('wa') || text, textMail = cust('mail') || text;
        if (r.dup?.owner) notice(T.dupTitle, T.cDup(r.dup.name || '—', r.dup.owner));
        const done = ch => { setShareChannel(r.id, ch); logQuote(data.user, rows.map(x => x.u), ch === 'mail' ? 'mail' : 'share'); };
        choiceDlg(T.shareVia, [
          { label: 'WhatsApp', value: 'wa', cls: 'primary' }, { label: 'Email', value: 'mail' },
          ...(navigator.share ? [{ label: T.viaOther, value: 'other' }] : []), { label: T.copyLink, value: 'copy' }], v => {
          done(v);
          if (v === 'wa') window.open(client.phone ? whatsappUrl(client.phone, textWa) : 'https://wa.me/?text=' + encodeURIComponent(textWa), '_blank');
          else if (v === 'mail') location.href = `mailto:${encodeURIComponent(client.email || '')}?subject=${encodeURIComponent(msg)}&body=${encodeURIComponent(textMail)}`;
          else if (v === 'other') navigator.share({ title: msg, text: textWa }).catch(() => {});
          else navigator.clipboard?.writeText(r.url).then(() => toast(T.linkCopied), () => prompt('', r.url));
        });
      }
    } catch (e) { wait.remove(); toast(T.linkFail); }
    busy.v = false;
  }
  const bg = h('div.sheet-bg', { onclick: e => e.target === bg && close() },
    h('div.sheet', {}, h('header', {}, h('button.sheet-x', { onclick: close, 'aria-label': 'close', html: '✕' }), h('h3', {}, T.comparison), h('span.lg', {}, `iSALES · ${name}`)),
      h('div.cols', {}, rows.map(r => h('div.col', {}, unitBlock(r, miniPlan(r.u), false, c)))),
      h('footer', {}, h('div.cform', {}, h('span.cl', {}, T.cClient), h('div.csec', {}, h('div.cnamew', {}, nameIn, sugs.name), h('div.cnamew', {}, phoneIn, sugs.phone), h('div.cnamew', {}, emailIn, sugs.email), pickBtn, found), h('div.csec.cks', {}, h('span.cl2', {}, T.cSource), srcBtns), h('div.csec.cks', {}, h('span.cl2', {}, T.cMeeting), meetBtns)), h('button.b.g', { onclick: close }, T.close), h('button.b.t', { onclick: send }, T.sendClient))));
  document.body.append(bg); trackKeyboard(bg);
  if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
  bg.addEventListener('focusin', e => { if (/INPUT|TEXTAREA/.test(e.target.tagName)) setTimeout(() => { fit(); e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 350); });
}
