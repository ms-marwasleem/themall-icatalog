import { h } from '../dom.js';
/** toggle(on, onSet, label): the ONE on/off switch (replaces "enabled / disabled" drop-downs). onSet(newValue) runs on each press; the caller redraws. Put it in a title row via tipHead(..., toggle(...)). */
export const toggle = (on, onSet, label) => h('button.tgl' + (on ? '.on' : ''), { type: 'button', role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': label, title: label, onclick: () => onSet(!on) }, h('i'));
