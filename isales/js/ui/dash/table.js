import { h } from '../dom.js';
import { dt, errMsg } from './dt.js';
import { toast } from '../dialog.js';
import { norm, latinDigits } from '../../core/text.js';

/**
 * Searchable, sortable table with inline-editable cells.
 * cols: [{key,label,type:'ro'|'text'|'num'|'select'|'node', get(row), render(row), options(row), editable(row), sort(row), w}]
 * onEdit(row, col, value) -> {err}|{ok}|undefined   (an error reverts the cell and shows a message)
 */
export function dtable({ cols, rows, searchKeys, searchPh, onEdit, toolbar, count }) {
  let q = '', sk = null, sd = 1;
  const D = dt(), head = h('thead'), body = h('tbody'), info = h('span.dt-n');
  const search = searchKeys ? h('input.numin.dt-s', { type: 'search', placeholder: searchPh || D.search, dir: 'auto', oninput: e => { q = norm(e.target.value); drawBody(); } }) : null;
  const wrap = h('div.dt-wrap', {}, h('table.dt', {}, head, body));
  const root = h('div.dtable', {}, h('div.dt-bar', {}, search, info, toolbar || null), wrap);
  const val = (r, c) => c.get ? c.get(r) : r[c.key];
  const commit = async (r, c, v) => { const res = await onEdit(r, c, v); if (res?.err) toast(errMsg(res.err), true); else if (res?.ok && res.toast) toast(res.toast); draw(); };
  function cell(r, c) {
    const edit = c.editable ? c.editable(r) : false, v = val(r, c), k = c.cls ? c.cls(r) : '', T = 'td' + (k ? '.' + k : '');
    if (c.type === 'node' || c.render) return h(T, {}, c.render(r));
    if (!edit || c.type === 'ro') return h(T + '.ro', {}, v == null || v === '' ? '—' : String(v));
    if (c.type === 'select') return h(T, {}, h('select.dsel.dc', { onchange: e => commit(r, c, e.target.value) }, c.options(r).map(o => h('option', { value: o.value, disabled: o.disabled, selected: String(o.value) === String(v) }, o.label))));
    const inp = h('input.dc' + (c.type === 'num' ? '.n' : ''), { type: 'text', inputmode: c.type === 'num' ? 'decimal' : null, value: v ?? '', placeholder: c.ph || '', autocomplete: 'off', dir: c.dir || null });
    inp.addEventListener('change', () => commit(r, c, c.type === 'num' ? parseFloat(latinDigits(inp.value).replace(',', '.')) : inp.value));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
    return h(T, {}, inp);
  }
  function drawHead() {
    head.replaceChildren(h('tr', {}, cols.map(c => h('th' + (c.sort || c.get || c.key ? '.s' : ''), { style: c.w ? { minWidth: c.w } : null, onclick: () => { if (c.type === 'node' && !c.sort) return; if (sk === c.key) sd = -sd; else { sk = c.key; sd = 1; } draw(); } },
      c.label, sk === c.key ? h('i.arr', {}, sd > 0 ? '▲' : '▼') : null))));
  }
  function drawBody() {
    let list = rows();
    if (q) list = list.filter(r => searchKeys.some(k => norm(typeof k === 'function' ? k(r) : r[k] ?? '').includes(q)));
    if (sk) { const c = cols.find(x => x.key === sk), f = r => c.sort ? c.sort(r) : val(r, c); list = [...list].sort((a, b) => { const x = f(a), y = f(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true })) * sd; }); }
    info.textContent = count ? count(list.length) : '';
    body.replaceChildren(...(list.length ? list.map(r => h('tr', {}, cols.map(c => cell(r, c)))) : [h('tr', {}, h('td.empty-row', { colspan: cols.length }, D.noRows))]));
  }
  function draw() { const sc = wrap.scrollLeft, st = wrap.scrollTop; drawHead(); drawBody(); wrap.scrollLeft = sc; wrap.scrollTop = st; }
  root.refresh = draw; draw(); return root;
}
