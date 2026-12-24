import { h } from '../dom.js';
import { icon } from '../icons.js';
import { ask } from '../dialog.js';
import { whatsappUrl } from '../phone.js';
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
