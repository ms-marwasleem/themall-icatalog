import { h } from './dom.js';
import { t } from '../i18n.js';
/** Small modal dialogs: confirm (ok/cancel), notice (ok only) and choice (list of options). Tap outside = cancel. */
function open(body, onClose) {
  const bg = h('div.sheet-bg.top', { onclick: e => e.target === bg && close() }, h('div.dlg', {}, body));
  function close() { bg.remove(); onClose?.(); }
  document.body.append(bg); return close;
}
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
