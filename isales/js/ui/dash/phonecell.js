import { h } from '../dom.js';
import { icon } from '../icons.js';
import { ask } from '../dialog.js';
import { whatsappUrl, phoneKey } from '../phone.js';
import { X } from './strings.js';

/** Ask "from X to Y?" before a client's name or phone changes. Resolves true when the user confirms. */
export const confirmChange = (kind, who, from, to) => { const C = X().cl; return ask(kind === 'name' ? C.confName : C.confPhone, C.confMsg(kind === 'name' ? C.wName : C.wPhone, who || from || to, from, to), C.confOk); };

/** Phone cell: the number as an editable field with two small icons beside it (call, WhatsApp). save(newValue) runs after the change. */
export function phoneCell(phone, editable, save) {
  const C = X().cl, inp = h('input.dc', { type: 'text', value: phone || '', placeholder: '—', dir: 'ltr', disabled: !editable, autocomplete: 'off' });
  inp.addEventListener('change', async () => { const v = inp.value.trim(); if (v === (phone || '')) return; const ok = await save(v); if (ok === false) inp.value = phone || ''; });
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
  const ic = (n, href, title, cls = '') => { const a = h('a.ibtn' + cls, { href: phone ? href : null, title, 'aria-label': title, target: n === 'whatsapp' ? '_blank' : null, rel: 'noopener' }); a.innerHTML = icon(n); if (!phone) a.setAttribute('aria-disabled', 'true'); return a; };
  return h('div.pcell', {}, inp, ic('phone', 'tel:' + phone, C.call), ic('whatsapp', whatsappUrl(phone || ''), C.wa, '.wa'));
}

/** Several numbers / e-mails in ONE cell: the first one with an arrow (like the employees column); the arrow opens the others, each on its own line, and "+" adds one.
 *  A new entry is saved on Enter or when the field loses focus (an empty field is dropped). Every number has a call icon and a WhatsApp icon; every e-mail a mail icon. */
export function multiCell({ kind, id, main, extras, editable, open, adding, redraw, saveMain, saveExtras, valid, flags = {}, setFlag }) {
  const C = X().cl, ph = kind === 'phone', ic = (n, href, title, cls = '', on = true) => { const a = h('a.ibtn' + cls, { href: on ? href : null, title, 'aria-label': title, target: n === 'whatsapp' ? '_blank' : null, rel: 'noopener' }); a.innerHTML = icon(n); if (!on) a.setAttribute('aria-disabled', 'true'); return a; };
  const field = (v, save, fresh) => { const inp = h('input.dc', { type: 'text', value: v || '', placeholder: fresh ? (ph ? C.phone : C.email) : '—', dir: 'ltr', disabled: !editable, autocomplete: 'off', inputmode: ph ? 'tel' : 'email' });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
    inp.addEventListener('change', async () => { const x = inp.value.trim(); if (x === (v || '')) return; if (x && !valid(x)) { inp.value = v || ''; save(null, true); return; } const r = await save(x); if (r === false) inp.value = v || ''; });
    if (fresh) { inp.addEventListener('blur', () => setTimeout(() => { if (!inp.value.trim()) { adding.delete(id); redraw(); } }, 120)); setTimeout(() => inp.focus(), 30); }
    return inp; };
  const flagOf = v => flags[phoneKey(v)] ?? 3; // 1 = calls, 2 = WhatsApp; a number with no stored flag keeps both
  /** A number's call / WhatsApp icons: lit = usable (tap to call / open WhatsApp), dim = off (tap to switch on). Press and hold (or right-click) a lit icon to switch it off. */
  const flagIcon = (v, n, bit, href, title, cls) => { const fl = flagOf(v), on = !!(fl & bit); if (!v) return ic(n, '', title, cls, false);
    if (on) { const a = ic(n, href, title, cls, true); if (editable && setFlag) { let t = null; const off = e => { e.preventDefault(); ask(title, C.flagOff, C.confOk).then(y => y && setFlag(v, fl & ~bit)); }; a.addEventListener('contextmenu', off); a.addEventListener('touchstart', () => { t = setTimeout(() => off({ preventDefault() {} }), 650); }, { passive: true }); ['touchend', 'touchmove', 'touchcancel'].forEach(ev => a.addEventListener(ev, () => clearTimeout(t), { passive: true })); } return a; }
    if (fl !== 0 && !isOpen) return null; // collapsed table: only the switched-on icons show; open the arrow (or add a number) to switch the others on
    const b = h('button.ibtn.off' + cls, { type: 'button', title: C.flagOn + ' ' + title, 'aria-label': C.flagOn + ' ' + title, disabled: !editable || !setFlag, onclick: () => setFlag(v, fl | bit) }); b.innerHTML = icon(n); return b; };
  const line = (v, save, fresh) => h('div.pcell', {}, field(v, save, fresh), ...(ph ? [flagIcon(v, 'phone', 1, 'tel:' + v, C.call, ''), flagIcon(v, 'whatsapp', 2, whatsappUrl(v || ''), C.wa, '.wa')] : [ic('mail', 'mailto:' + v, C.email, '', !!v)]));
  const isOpen = open.has(id) || adding.has(id), more = extras.length > 0;
  const upd = async (i, x) => { const list = extras.slice(); if (x) list[i] = x; else list.splice(i, 1); const r = await saveExtras(list); if (r !== false) redraw(); return r; };
  const head = h('div.mline', {}, line(main, saveMain),
    more ? h('button.stf-btn' + (isOpen ? '.on' : ''), { type: 'button', 'aria-expanded': String(isOpen), title: C.moreStaff, onclick: () => { open.has(id) ? open.delete(id) : open.add(id); adding.delete(id); redraw(); } }, String(extras.length), h('i', {}, '▾')) : null,
    editable && (main || more) ? h('button.stf-btn.plus', { type: 'button', title: ph ? C.phonesX : C.emailsX, 'aria-label': ph ? C.phonesX : C.emailsX, onclick: () => { open.add(id); adding.add(id); redraw(); } }, '+') : null);
  if (!isOpen) return h('div.mcell', {}, head);
  return h('div.mcell', {}, head, ...extras.map((v, i) => line(v, x => upd(i, x))),
    adding.has(id) ? line('', async x => { if (x === null) return; adding.delete(id); const r = await saveExtras([...extras, x]); redraw(); return r; }, true) : null);
}
