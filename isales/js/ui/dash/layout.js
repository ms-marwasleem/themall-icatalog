import { h } from '../dom.js';
/** infoTip: the ONE way to show an explanatory sentence. A small "i" button; its text slides open under the heading when pressed, and closes when pressed again or when the user taps outside.
 *  tipHead(tag, title, text, ...extra) = heading + "i" (+ extra nodes after it); tipBox(text) = just the "i" and its text (use inside a toolbar row). Never use it for empty states or important warnings. */
let wired = false;
const closeAll = except => document.querySelectorAll('.itip.open').forEach(t => { if (t !== except) setOpen(t, false); });
const setOpen = (t, on) => { t.classList.toggle('open', on); t.querySelector('.itip-btn')?.setAttribute('aria-expanded', on ? 'true' : 'false'); };
const parts = text => {
  if (!wired) { wired = true; document.addEventListener('click', e => { if (!e.target.closest?.('.itip')) closeAll(); }, true); }
  const btn = h('button.itip-btn', { type: 'button', 'aria-expanded': 'false', 'aria-label': 'i' }, 'i'), body = h('div.itip-body', {}, h('div.itip-in', {}, ...[].concat(text)));
  return { btn, body };
};
export const tipHead = (tag, title, text, ...extra) => {
  const { btn, body } = parts(text), wrap = h('div.ihead.itip', {}, h(tag, {}, title), btn, ...extra.flat().filter(Boolean), body);
  btn.addEventListener('click', () => { const on = !wrap.classList.contains('open'); closeAll(wrap); setOpen(wrap, on); });
  return wrap;
};
export const tipBox = text => {
  const { btn, body } = parts(text), wrap = h('div.ihead.itip.bare', {}, btn, body);
  btn.addEventListener('click', () => { const on = !wrap.classList.contains('open'); closeAll(wrap); setOpen(wrap, on); });
  return wrap;
};
/** The one dashboard page layout: title and filters / tabs sit OUTSIDE, everything else (cards, charts, tables) sits INSIDE one rectangle. The optional `search` is the page's search field: it sits on the title row at the END (left in Arabic). The optional `tip` (the page's explanation) becomes the "i" next to the title. Returns the children of the page root. */
/** Order rule for every title row: the coloured (primary) button is LAST, i.e. at the far END edge (left in Arabic, right in English); dark / outline buttons, menus and search come before it. */
const isPrimary = e => !!e?.classList?.contains('primary');
export const tools = x => { const l = [].concat(x || []).flat().filter(Boolean), sorted = [...l.filter(e => !isPrimary(e)), ...l.filter(isPrimary)]; return sorted.length ? h('div.ttools', {}, ...sorted) : null; };
/** pageHead(title, tip, ...actions): the title row of a page or of a section: title + «i» at the START, actions (primary button, action menu, search) at the END. */
export const pageHead = (title, tip, ...acts) => title ? (tip ? tipHead('h4.sech', title, tip, tools(acts)) : h('div.ihead', {}, h('h4.sech', {}, title), tools(acts))) : null;
export const frame = (title, head, body, tip, search) => [title ? (tip ? tipHead('h4.sech', title, tip, tools(search)) : search ? h('div.ihead', {}, h('h4.sech', {}, title), tools(search)) : h('h4.sech', {}, title)) : (tip ? tipBox(tip) : null), ...head.flat(), h('div.card2.dbox', {}, ...body.flat())].filter(Boolean);
import { nav } from './dashnav.js';
import { N } from './strings2.js';
/** goLink(tab): a small button that opens the dashboard page where `tab` is edited (same navigation as the global search). Null when the user may not open that page, so only the explanation remains. */
export const goLink = (tab, label) => nav.go && nav.can(tab) ? h('button.btn.sm.golink', { type: 'button', onclick: () => nav.go(tab) }, label || N().go[tab] || tab) : null;
/** emptyState(text, tab): the explanation of an empty list or statistic, with the shortcut at the END (left in Arabic) when the user may edit the source. */
export const emptyState = (text, tab, label) => h('div.empty.estate', {}, h('span.sub', {}, text), goLink(tab, label));
