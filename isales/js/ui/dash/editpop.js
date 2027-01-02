import { h } from '../dom.js';
import { modal } from '../dialog.js';
import { dt } from './dt.js';

/** Editing a table cell: a small popup with the whole value, room to type, the right keyboard and «حفظ» / «إلغاء».
 *  ed = { node, get(), focus() } (the editor a cell already builds); save(value) may return false to keep the popup open (the reason is shown with a toast by the caller). */
export function editPop({ title, ed, save, onCancel, hint }) {
  const D = dt(); let close, busy = false, saved = false;
  const done = async () => { if (busy) return; busy = true; let r; try { r = await save(ed.get()); } finally { busy = false; } if (r === false) { ed.focus?.(); return; } saved = true; close(); };
  const body = [h('h3', {}, title), h('div.fld.ep-fld', {}, ed.node), hint ? h('small.dim', {}, hint) : null,
    h('div.btn-row', {}, h('button.btn', { type: 'button', onclick: () => close() }, D.cancel), h('button.btn.primary', { type: 'button', onclick: done }, D.save))];
  close = modal(body, () => { if (!saved) onCancel?.(); }, 'form.editpop');
  const bg = document.querySelector('.sheet-bg.top:last-of-type');
  bg?.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); done(); } else if (e.key === 'Escape') close(); });
  setTimeout(() => ed.focus?.(), 40);
  return close;
}

/** Editor for a single-choice field: every option is shown open as a choice (no dropdown), the current one highlighted; tapping another moves the highlight. Same shape as the other editors: { node, get(), focus() }. */
export function choiceEd(opts, cur, { color } = {}) {
  let val = cur; const btns = new Map();
  const mark = () => btns.forEach((b, k) => { const on = k === String(val); b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
  const node = h('div.ep-opts', { role: 'radiogroup' }, opts.map(o => { const b = h('button.ep-opt', { type: 'button', role: 'radio', disabled: o.disabled || null, style: color?.(o) ? { '--sc': color(o) } : null, onclick: () => { val = o.value; mark(); } }, h('i'), h('span', {}, o.label)); btns.set(String(o.value), b); return b; }));
  mark();
  return { node, get: () => val, focus: () => (btns.get(String(val)) || node.querySelector('button'))?.focus() };
}
