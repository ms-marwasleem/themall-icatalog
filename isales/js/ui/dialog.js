import { h, pwWrap } from './dom.js';
import { t, getLang } from '../i18n.js';
import { latinDigits } from '../core/text.js';
import { trackKeyboard } from './keyboard.js';
/** Small modal dialogs: confirm (ok/cancel), notice (ok only) and choice (list of options). Tap outside = cancel. */
function open(body, onClose, cls = '') {
  const bg = h('div.sheet-bg.top', { onclick: e => e.target === bg && close() }, h('div.dlg' + (cls ? '.' + cls : ''), {}, h('button.dlg-x', { onclick: () => close(), 'aria-label': 'close', html: '✕' }), body));
  function close() { if (!bg.isConnected) return; bg.remove(); onClose?.(); }
  document.body.append(bg); trackKeyboard(bg); return close;
}
/** modal(body, onClose): opens a custom dialog (same shell as the others); returns close(). */
export const modal = open;
export function notice(title, msg) {
  const T = t(); let close;
  close = open([h('h3', {}, title), msg ? h('p', {}, msg) : null, h('div.btn-row', {}, h('button.btn.primary', { onclick: () => close() }, T.ok))]);
}
export function confirmDlg(title, msg, onOk, okLabel) {
  const T = t(); let close;
  close = open([h('h3', {}, title), h('p', {}, msg), h('div.btn-row', {}, h('button.btn', { onclick: () => close() }, T.cancel), h('button.btn.primary', { onclick: () => { close(); onOk(); } }, okLabel || T.confirm))]);
}
/** options: [{label, value, disabled, cls}] */
export function choiceDlg(title, options, onPick) {
  const T = t(); let close;
  close = open([h('h3', {}, title), h('div.choices', {}, options.map(o => h('button.btn' + (o.cls ? '.' + o.cls : ''), { disabled: o.disabled, onclick: () => { close(); onPick(o.value); } }, o.label))),
    h('div.btn-row', {}, h('button.btn', { onclick: () => close() }, T.cancel))]);
}

/** Small toast message (auto-hides). */
export function toast(msg, bad, action) {
  const el = h('div.toast' + (bad ? '.bad' : '') + (action ? '.act' : ''), {}, msg); document.body.append(el);
  if (action) el.append(h('button.toast-undo', { type: 'button', onclick: () => { el.remove(); action.fn(); } }, action.label));
  const life = action ? 6000 : 2600; setTimeout(() => el.classList.add('out'), life); setTimeout(() => el.remove(), life + 400);
}
/**
 * Generic form dialog. fields: [{key,label,type:'text'|'password'|'number'|'select'|'checks'|'area'|'info', options:[{value,label}], value, hint, placeholder}]
 * A select may have onchange(value, set) where set(key, value) refills another field.
 * onSubmit(values) returns an error message string to show inline, or nothing to close the dialog.
 */
export function formDlg(title, fields, onSubmit, { okLabel, note, cancelLabel, onCancel } = {}) {
  const T = t(); let close;
  const inputs = {}, errBox = h('div.lerr'); errBox.hidden = true;
  const rows = fields.map(f => {
    let el;
    if (f.type === 'link') return h('div.fld', {}, h('button.linkbtn', { type: 'button', onclick: f.onclick }, f.label));
    if (f.type === 'info') return h('div.fld.info', {}, f.label ? h('label', {}, f.label) : null, h('div.infoval', {}, f.value));
    if (f.type === 'select') el = h('select.dsel', {}, f.options.map(o => h('option', { value: o.value, selected: String(o.value) === String(f.value) }, o.label)));
    else if (f.type === 'checks') { const boxes = f.options.map(o => h('label.chk', {}, h('input', { type: 'checkbox', value: o.value, checked: (f.value || []).includes(o.value) }), h('span', {}, o.label))); el = h('div.chks', {}, boxes); el.get = () => boxes.map(b => b.firstChild).filter(i => i.checked).map(i => i.value); el.set = vs => boxes.forEach(b => { b.firstChild.checked = (vs || []).includes(b.firstChild.value); }); }
    else if (f.type === 'area') el = h('textarea.numin.ta', { placeholder: f.placeholder || '' }, f.value || '');
    else el = h('input.numin', { type: f.type === 'password' ? 'password' : 'text', inputmode: f.type === 'number' ? 'decimal' : null, placeholder: f.placeholder || '', value: f.value ?? '', autocomplete: 'off', dir: f.dir || 'auto' });
    inputs[f.key] = el; el.f = f;
    if (f.onchange) el.addEventListener('change', () => f.onchange(el.value, (k, v) => { const t = inputs[k]; if (!t) return; if (t.set) t.set(v); else t.value = v ?? ''; })); // lets a select refill other fields (e.g. a job's default permissions)
    return h('div.fld', {}, h('label', {}, f.label), f.type === 'password' ? pwWrap(el) : el, f.hint ? h('small', {}, f.hint) : null);
  });
  const read = () => Object.fromEntries(fields.filter(f => f.type !== 'info' && f.type !== 'link').map(f => { const el = inputs[f.key]; return [f.key, f.type === 'checks' ? el.get() : f.type === 'number' ? parseFloat(latinDigits(el.value).replace(',', '.')) : el.value]; }));
  let sent = false;
  const submit = () => { const r = onSubmit(read()); if (typeof r === 'string' && r) { errBox.textContent = r; errBox.hidden = false; } else { sent = true; close(); } };
  const bg = h('div.sheet-bg.top', { onclick: e => e.target === bg && close() }, h('div.dlg.form', {}, h('button.dlg-x', { onclick: () => close(), 'aria-label': 'close', html: '✕' }), h('h3', {}, title), note ? (Array.isArray(note) ? h('div.dnote', {}, ...note.map(l => h('div', {}, l))) : h('p', {}, note)) : null, rows, errBox,
    h('div.btn-row', {}, h('button.btn', { onclick: () => close() }, cancelLabel || T.cancel), onSubmit ? h('button.btn.primary', { onclick: submit }, okLabel || T.confirm) : null)));
  close = () => { if (!bg.isConnected) return; bg.remove(); if (!sent) onCancel?.(); }; document.body.append(bg); trackKeyboard(bg);
  const first = bg.querySelector('input.numin,textarea'); if (first && !fields.some(f => f.noFocus)) setTimeout(() => first.focus(), 30);
  bg.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') submit(); });
  return close;
}

/** Promise-based confirm: resolves true (confirm) or false (cancel / tap outside). */
export function ask(title, msg, okLabel, cancelLabel) {
  const T = t();
  return new Promise(res => { let done = false, close; const fin = v => { if (!done) { done = true; res(v); } };
    close = open([h('h3', {}, title), h('p', {}, msg), h('div.btn-row', {}, h('button.btn', { onclick: () => close() }, cancelLabel || T.cancel), h('button.btn.primary', { onclick: () => { fin(true); close(); } }, okLabel || T.confirm))], () => fin(false)); });
}

/** The ONE «are you sure you want to delete?» pop-up: every deletion in the project goes through it (or through `ask` with a message that ends with this question). */
export const askDelete = (what, title, msg) => { const en = getLang() === 'en'; return ask(title || (en ? 'Confirm delete' : 'تأكيد الحذف'), msg || [what, en ? 'Are you sure you want to delete?' : 'هل أنت متأكد من الحذف؟'].filter(Boolean).join(' '), en ? 'OK' : 'موافق', en ? 'Back' : 'رجوع'); };
