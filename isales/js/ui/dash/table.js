import { h } from '../dom.js';
import { dt, errMsg } from './dt.js';
import { toast } from '../dialog.js';
import { editPop } from './editpop.js';

/** Pencil icon: it marks an editable cell. Tapping the cell (or the pencil) opens a small popup with the whole value, the right keyboard and «حفظ» / «إلغاء»; nothing is edited inside the row. */
export const PEN = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
/**
 * Builds a popup-edited cell: `view` is a list of nodes shown normally; `editor()` returns {node, get(), focus()}; `save(value)` runs on «حفظ» (return false to keep the popup open). `title` = popup title (the column name).
 */
export function penCell(T, view, editor, save, title = '') {
  const D = dt(), td = h(T + '.tapedit', { role: 'button', tabindex: 0, 'aria-label': title || D.edit });
  const start = () => editPop({ title: title || D.edit, ed: editor(), save });
  td.replaceChildren(h('div.pv', {}, h('span.pvv', {}, ...view), h('button.pen', { type: 'button', title: D.edit, 'aria-label': D.edit, html: PEN, onclick: e => { e.stopPropagation(); start(); } })));
  td.addEventListener('click', e => { if (e.target.closest('a,input,select,textarea,.pen')) return; e.stopPropagation(); start(); });
  td.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === td) { e.preventDefault(); start(); } });
  return td;
}
import { norm, latinDigits } from '../../core/text.js';

/**
 * Searchable, sortable table with inline-editable cells.
 * cols: [{key,label,type:'ro'|'text'|'num'|'select'|'node', get(row), render(row), options(row), editable(row), sort(row), w}]
 * onEdit(row, col, value) -> {err}|{ok}|undefined   (an error reverts the cell and shows a message)
 */
export function dtable({ cols, rows, searchKeys, searchPh, onEdit, toolbar, count, filters = true, stickyLast = false, initial }) {
  let sk = null, sd = 1; const cf = {};
  const D = dt(), head = h('thead'), hrow = h('tr'), body = h('tbody'), info = h('span.dt-n');
  const search = null;
  head.append(hrow);
  const wrap = h('div.dt-wrap', {}, h('table.dt' + (stickyLast ? '.sl' : ''), {}, head, body));
  const root = h('div.dtable', {}, h('div.dt-bar', {}, search, info, toolbar || null), wrap);
  const val = (r, c) => c.get ? c.get(r) : r[c.key];
  const commit = async (r, c, v) => { const old = val(r, c), res = await onEdit(r, c, v);
    if (res?.err) toast(errMsg(res.err), true); else if (res?.ok && res.toast) toast(res.toast);
    else if (String(val(r, c) ?? '') === String(v ?? '') && String(old ?? '') !== String(v ?? '')) toast(D.saved, false, { label: D.undo, fn: async () => { const u = await onEdit(r, c, old); if (u?.err) toast(errMsg(u.err), true); draw(); } });
    draw(); };
  function cell(r, c) {
    const edit = c.editable ? c.editable(r) : false, v = val(r, c), k = c.cls ? c.cls(r) : '', T = 'td' + (k ? '.' + k : '');
    if (c.type === 'node' || c.render) return h(T, {}, c.render(r));
    const emp = () => h('span.dim.dempty', {}, c.empty || D.emp?.[c.key] || D.emp?.any || '—'); // an empty cell says what is missing (muted text), never a bare dash
    const uni = c.unit && v != null && v !== '' ? h('span.dunit', {}, c.unit) : null; // unit shown beside the number (م² for areas, م for lengths)
    if (!edit || c.type === 'ro') return h(T + '.ro', {}, v == null || v === '' ? emp() : String(v), uni, c.note?.(r) ? h('span.dnote', {}, c.note(r)) : null);
    if (c.type === 'select') { const opts = c.options(r), cur = opts.find(o => String(o.value) === String(v));
      return penCell(T, [c.note?.(r) ? h('span.dnote.top', {}, c.note(r)) : null, cur && cur.label !== '' ? h('span', {}, cur.label) : emp()], () => { const sel = h('select.dsel.dc', {}, opts.map(o => h('option', { value: o.value, disabled: o.disabled, selected: String(o.value) === String(v) }, o.label))); return { node: sel, get: () => sel.value, focus: () => sel.focus() }; }, nv => commit(r, c, nv), c.label); }
    return penCell(T, [v == null || v === '' ? h('span.pvt.dim.dempty', {}, c.empty || D.emp?.[c.key] || D.emp?.any || '—') : h('span', { dir: c.dir || null, class: 'pvt' }, String(v)), uni], () => { const long = c.multi || c.key === 'notes', inp = long ? h('textarea.dc.ta', { rows: 5, placeholder: c.ph || '', dir: c.dir || 'auto' }, v ?? '') : h('input.dc' + (c.type === 'num' ? '.n' : ''), { type: 'text', inputmode: c.inputmode || (c.type === 'num' ? 'decimal' : null), enterkeyhint: 'done', value: v ?? '', placeholder: c.ph || '', autocomplete: 'off', dir: c.dir || null }), get = () => c.type === 'num' ? parseFloat(latinDigits(inp.value).replace(',', '.')) : inp.value;
return { node: uni ? h('div.dcu', {}, inp, h('span.dunit', {}, c.unit)) : inp, get, focus: () => { inp.focus(); inp.select?.(); } }; }, nv => commit(r, c, nv), c.label);
  }
  /** Text a column is filtered on (what the cell shows). */
  const ftext = (r, c) => { const v = c.ftext ? c.ftext(r) : c.get ? c.get(r) : c.type === 'node' ? '' : r[c.key]; return v == null ? '' : String(v); };
  /** Header filter rule: a typing filter only on TEXT columns (name, phone…); a dropdown on enumerations (fopts / select); dates, times, counts, amounts and actions only sort (arrows). */
  const SORT_ONLY = new Set(['at', 'created', 'first_open', 'last_open', 'last', 'late', 'gap', 'follow', 'act', 'actions', 'acts', 'what', 'offers', 'rate', 'avg', 'sold', 'res', 'opens', 'opened', 'clients', 'users', 'units', 'n', 'n2', 'calls', 'disc', 'down', 'km', 'min', 'years']);
  const sortOnly = c => c.sortOnly || ((c.type === 'num' || c.type === 'number' || SORT_ONLY.has(c.key) || (c.key === 'sent' && c.type === 'ro')) && !optsOf(c));
  const filterable = c => filters && !c.nofilter && !sortOnly(c) && (c.ftext || c.get || (c.type !== 'node' && !c.render));
  const optsOf = c => c.fopts ? c.fopts() : c.type === 'select' && c.options ? c.options() : c.enumF ? [...new Set(rows().map(r => ftext(r, c)).filter(Boolean))].sort().map(x => ({ value: x, label: x })) : null; // enumF: an enumeration whose choices are the distinct values in the column
  const arrows = {}, syncs = [];
  const setSort = c => { if (c.type === 'node' && !c.sort) return; if (sk === c.key) sd = -sd; else { sk = c.key; sd = 1; } for (const k in arrows) arrows[k].textContent = k === sk ? (sd > 0 ? '▲' : '▼') : ''; drawBody(); };
  /** The header cell itself is the filter box: it shows the column name, and a tap turns it into a text box or a dropdown. */
  function headCell(c) {
    const sortable = c.sort || c.get || c.key, arr = h('i.arr'); arrows[c.key] = arr;
    const sortBtn = sortable ? h('button.fh-sort', { type: 'button', title: D.sort, onclick: () => setSort(c) }, h('span', {}, '⇅'), arr) : null;
    if (!filterable(c)) return h('th', { style: c.w ? { minWidth: c.w } : null }, h('div.fh', {}, h('span.fh-l' + (sortable ? '.s' : ''), { onclick: sortable ? () => setSort(c) : null }, c.label), sortBtn));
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
  if (initial) for (const [k, v] of Object.entries(initial)) { cf[k] = norm(v); raw[k] = v; }
  hrow.replaceChildren(...cols.map(headCell));
  function drawBody() {
    let list = rows();
    for (const c of cols) { const f = cf[c.key]; if (!f) continue; const o = optsOf(c); list = list.filter(r => c.fmatch ? c.fmatch(r, f) : o ? (c.fval ? c.fval(r) : val(r, c) ?? '') === f || ftext(r, c) === (o.find(x => x.value === f)?.label) : norm(ftext(r, c)).includes(f)); }
    if (sk) { const c = cols.find(x => x.key === sk), f = r => c.sort ? c.sort(r) : val(r, c); list = [...list].sort((a, b) => { const x = f(a), y = f(b); return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), undefined, { numeric: true })) * sd; }); }
    info.textContent = count ? count(list.length) : '';
    body.replaceChildren(...(list.length ? list.map(r => h('tr', { 'data-id': r.id ?? null }, cols.map(c => { const td = cell(r, c); td.dataset.label = c.label || ''; td.dataset.key = c.key; return td; }))) : [h('tr', {}, h('td.empty-row', { colspan: cols.length }, D.noRows))]));
  }
  function draw() { const sc = wrap.scrollLeft, st = wrap.scrollTop; syncs.forEach(f => f()); drawBody(); wrap.scrollLeft = sc; wrap.scrollTop = st; }
  root.refresh = draw; draw(); return root;
}
