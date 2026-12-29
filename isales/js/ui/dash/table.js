import { h } from '../dom.js';
import { dt, errMsg } from './dt.js';
import { toast } from '../dialog.js';
import { norm, latinDigits } from '../../core/text.js';

/**
 * Searchable, sortable table with inline-editable cells.
 * cols: [{key,label,type:'ro'|'text'|'num'|'select'|'node', get(row), render(row), options(row), editable(row), sort(row), w}]
 * onEdit(row, col, value) -> {err}|{ok}|undefined   (an error reverts the cell and shows a message)
 */
export function dtable({ cols, rows, searchKeys, searchPh, onEdit, toolbar, count, filters = true, stickyLast = false }) {
  let sk = null, sd = 1; const cf = {};
  const D = dt(), head = h('thead'), hrow = h('tr'), body = h('tbody'), info = h('span.dt-n');
  const search = null;
  head.append(hrow);
  const wrap = h('div.dt-wrap', {}, h('table.dt' + (stickyLast ? '.sl' : ''), {}, head, body));
  const root = h('div.dtable', {}, h('div.dt-bar', {}, search, info, toolbar || null), wrap);
  const val = (r, c) => c.get ? c.get(r) : r[c.key];
  const commit = async (r, c, v) => { const res = await onEdit(r, c, v); if (res?.err) toast(errMsg(res.err), true); else if (res?.ok && res.toast) toast(res.toast); draw(); };
  function cell(r, c) {
    const edit = c.editable ? c.editable(r) : false, v = val(r, c), k = c.cls ? c.cls(r) : '', T = 'td' + (k ? '.' + k : '');
    if (c.type === 'node' || c.render) return h(T, {}, c.render(r));
    const uni = c.unit && v != null && v !== '' ? h('span.dunit', {}, c.unit) : null; // unit shown beside the number (م² for areas, م for lengths)
    if (!edit || c.type === 'ro') return h(T + '.ro', {}, v == null || v === '' ? '—' : String(v), uni, c.note?.(r) ? h('span.dnote', {}, c.note(r)) : null);
    if (c.type === 'select') return h(T, {}, c.note?.(r) ? h('span.dnote.top', {}, c.note(r)) : null, h('select.dsel.dc', { onchange: e => commit(r, c, e.target.value) }, c.options(r).map(o => h('option', { value: o.value, disabled: o.disabled, selected: String(o.value) === String(v) }, o.label))));
    const inp = h('input.dc' + (c.type === 'num' ? '.n' : ''), { type: 'text', inputmode: c.type === 'num' ? 'decimal' : null, value: v ?? '', placeholder: c.ph || '', autocomplete: 'off', dir: c.dir || null });
    inp.addEventListener('change', () => commit(r, c, c.type === 'num' ? parseFloat(latinDigits(inp.value).replace(',', '.')) : inp.value));
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
    return h(T, {}, uni ? h('div.dcu', {}, inp, h('span.dunit', {}, c.unit)) : inp);
  }
  /** Text a column is filtered on (what the cell shows). */
  const ftext = (r, c) => { const v = c.ftext ? c.ftext(r) : c.get ? c.get(r) : c.type === 'node' ? '' : r[c.key]; return v == null ? '' : String(v); };
  const filterable = c => filters && !c.nofilter && (c.ftext || c.get || (c.type !== 'node' && !c.render));
  const optsOf = c => c.fopts ? c.fopts() : c.type === 'select' && c.options ? c.options() : null;
  const arrows = {}, syncs = [];
  const setSort = c => { if (c.type === 'node' && !c.sort) return; if (sk === c.key) sd = -sd; else { sk = c.key; sd = 1; } for (const k in arrows) arrows[k].textContent = k === sk ? (sd > 0 ? '▲' : '▼') : ''; drawBody(); };
  /** The header cell itself is the filter box: it shows the column name, and a tap turns it into a text box or a dropdown. */
  function headCell(c) {
    const sortable = c.sort || c.get || c.key, arr = h('i.arr'); arrows[c.key] = arr;
    const sortBtn = sortable ? h('button.fh-sort', { type: 'button', title: D.sort, onclick: () => setSort(c) }, h('span', {}, '⇅'), arr) : null;
    if (!filterable(c)) return h('th', { style: c.w ? { minWidth: c.w } : null }, h('div.fh', {}, h('span.fh-l' + (sortable ? '.s' : ''), { onclick: sortable ? () => setSort(c) : null }, c.label, arr)));
    const o0 = optsOf(c); let box;
    const clear = h('button.fh-x', { type: 'button', title: D.clearF, onclick: e => { e.stopPropagation(); cf[c.key] = ''; sync(); drawBody(); } }, '×');
    if (o0) {
      const sel = h('select.fh-sel', { 'aria-label': c.label, onchange: e => { cf[c.key] = e.target.value; sync(); drawBody(); } });
      let sig = ''; const fill = () => { const o = optsOf(c).filter(x => x.value !== ''), g = JSON.stringify(o.map(x => [x.value, x.label])); if (g === sig) return; sig = g; sel.replaceChildren(h('option', { value: '' }, c.label), ...o.map(x => h('option', { value: x.value }, x.label))); sel.value = cf[c.key] || ''; };
      var sync = () => { fill(); sel.value = cf[c.key] || ''; box.classList.toggle('on', !!cf[c.key]); }; box = h('div.fh-box.sel', {}, h('span.fh-sz', {}, c.label), sel, clear);
    } else {
      const lab = h('span.fh-t'), inp = h('input.fh-in', { type: 'text', dir: 'auto', autocomplete: 'off', 'aria-label': c.label, oninput: e => { cf[c.key] = norm(e.target.value); raw[c.key] = e.target.value; box.classList.toggle('on', !!cf[c.key]); drawBody(); },
        onblur: () => { if (!inp.value) box.classList.remove('edit'); lab.textContent = inp.value || c.label; }, onkeydown: e => { if (e.key === 'Enter' || e.key === 'Escape') inp.blur(); } });
      const open = () => { box.classList.add('edit'); inp.focus(); };
      var sync = () => { inp.value = cf[c.key] ? (raw[c.key] || cf[c.key]) : ''; lab.textContent = inp.value || c.label; box.classList.toggle('on', !!cf[c.key]); if (!cf[c.key]) box.classList.remove('edit'); };
      box = h('div.fh-box', { onclick: open }, lab, inp, clear); lab.textContent = c.label;
    }
    syncs.push(sync);
    return h('th', { style: c.w ? { minWidth: c.w } : null }, h('div.fh', {}, box, sortBtn));
  }
  const raw = {};
  hrow.replaceChildren(...cols.map(headCell));
  function drawBody() {
    let list = rows();
    for (const c of cols) { const f = cf[c.key]; if (!f) continue; const o = c.fopts ? c.fopts() : c.type === 'select' && c.options ? c.options() : null; list = list.filter(r => c.fmatch ? c.fmatch(r, f) : o ? (c.fval ? c.fval(r) : val(r, c) ?? '') === f || ftext(r, c) === (o.find(x => x.value === f)?.label) : norm(ftext(r, c)).includes(f)); }
    if (sk) { const c = cols.find(x => x.key === sk), f = r => c.sort ? c.sort(r) : val(r, c); list = [...list].sort((a, b) => { const x = f(a), y = f(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true })) * sd; }); }
    info.textContent = count ? count(list.length) : '';
    body.replaceChildren(...(list.length ? list.map(r => h('tr', {}, cols.map(c => cell(r, c)))) : [h('tr', {}, h('td.empty-row', { colspan: cols.length }, D.noRows))]));
  }
  function draw() { const sc = wrap.scrollLeft, st = wrap.scrollTop; syncs.forEach(f => f()); drawBody(); wrap.scrollLeft = sc; wrap.scrollTop = st; }
  root.refresh = draw; draw(); return root;
}
