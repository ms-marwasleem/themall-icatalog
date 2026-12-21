import { h } from '../dom.js';
import { toast } from '../dialog.js';
import { errMsg } from './dt.js';
import { latinDigits } from '../../core/text.js';
/** Small labelled inline inputs shared by the settings pages. onSet(value) returns {err}|{ok}; errors toast and the page redraws. */
export const fld = (label, input, cls) => h('label.f' + (cls ? '.' + cls : ''), {}, h('span', {}, label), input);
export function numIn(value, onSet, { w, suffix, step } = {}) {
  const i = h('input.numin.sm', { type: 'text', inputmode: 'decimal', value: String(value ?? ''), autocomplete: 'off', style: w ? { width: w } : null });
  i.addEventListener('change', () => { const v = parseFloat(latinDigits(i.value).replace(',', '.')); done(onSet(isFinite(v) ? v : NaN)); });
  i.addEventListener('keydown', e => e.key === 'Enter' && i.blur());
  return suffix ? h('span.sfx', {}, i, h('small', {}, suffix)) : i;
}
export function txtIn(value, onSet, { w, ph, dir } = {}) {
  const i = h('input.numin.sm', { type: 'text', value: value ?? '', placeholder: ph || '', dir: dir || null, autocomplete: 'off', style: w ? { width: w } : null });
  i.addEventListener('change', () => done(onSet(i.value))); i.addEventListener('keydown', e => e.key === 'Enter' && i.blur()); return i;
}
export const selIn = (value, options, onSet) => h('select.dsel.sm', { onchange: e => done(onSet(e.target.value)) }, options.map(([v, l]) => h('option', { value: v, selected: String(v) === String(value) }, l)));
export function done(r) { if (r?.err) toast(errMsg(r.err), true); else if (r) toast(r.msg || '✓'); }
