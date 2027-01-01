import { h } from '../dom.js';
/** actionMenu(label, items): the ONE dashboard component for several secondary actions: a single button with a drop-down list.
 *  items = [{ label, onclick } | null | false]; empty entries are skipped (build them with the permission check), and with no entry left it returns null (no empty button).
 *  The primary action (e.g. "+ إضافة") stays a normal button next to it; both sit at the END of the title row (frame()'s `tools`). */
let wired = false;
const closeAll = except => document.querySelectorAll('.amenu.open').forEach(m => { if (m !== except) setOpen(m, false); });
const setOpen = (m, on) => { m.classList.toggle('open', on); m.querySelector('.amenu-btn')?.setAttribute('aria-expanded', on ? 'true' : 'false'); };
export const actionMenu = (label, items) => {
  const list = items.filter(Boolean);
  if (!list.length) return null;
  if (!wired) {
    wired = true;
    document.addEventListener('click', e => { if (!e.target.closest?.('.amenu')) closeAll(); }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeAll(); });
  }
  const btn = h('button.btn.sm.amenu-btn', { type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, label, h('i.amenu-car')),
    pop = h('div.amenu-pop', { role: 'menu' }, ...list.map(it => h('button.amenu-it', { type: 'button', role: 'menuitem', onclick: () => { setOpen(wrap, false); it.onclick(); } }, it.label))),
    wrap = h('div.amenu', {}, btn, pop);
  btn.addEventListener('click', () => { const on = !wrap.classList.contains('open'); closeAll(wrap); setOpen(wrap, on); });
  return wrap;
};

/** ---- Table / row actions: ONE component for the actions column of every table and list row.
 *  rowActions(items, del): a drop-down button «اختر الإجراء» (all actions except delete) + a trash ICON for delete.
 *  items = [{ label, onclick, href? } | null | false]; an item with `href` opens that link (call, mailto...).
 *  del = { what, title?, msg?, run } | null: the trash icon ALWAYS opens the confirm pop-up (موافق / رجوع) and runs `run()` only after OK.
 *  The list is a floating menu on <body> (not clipped by the table's scroll box), opened under the button and aligned to its END edge (RTL/LTR aware). */
import { icon } from '../icons.js';
import { askDelete } from '../dialog.js';
import { getLang } from '../../i18n.js';
let fl = null;
const closeFloat = () => { fl?.remove(); fl = null; };
/** floatMenu(anchor, items): a small floating list under `anchor`. */
export const floatMenu = (anchor, items) => {
  closeFloat();
  const list = items.filter(Boolean); if (!list.length) return;
  const rtl = getComputedStyle(anchor).direction === 'rtl';
  const pop = h('div.amenu-pop.float', { role: 'menu' }, ...list.map(it => h(it.href ? 'a.amenu-it' : 'button.amenu-it', it.href ? { href: it.href, target: it.target || null, rel: 'noopener', role: 'menuitem', onclick: () => { closeFloat(); it.onclick?.(); } } : { type: 'button', role: 'menuitem', onclick: () => { closeFloat(); it.onclick(); } }, it.label)));
  document.body.append(pop); fl = pop;
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, hgt = pop.offsetHeight;
  let x = rtl ? r.right - w : r.left; x = Math.max(8, Math.min(x, innerWidth - w - 8));
  let y = r.bottom + 6; if (y + hgt > innerHeight - 8) y = Math.max(8, r.top - hgt - 6);
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
  const off = e => { if (!pop.contains(e.target)) { closeFloat(); cleanup(); } }, key = e => { if (e.key === 'Escape') { closeFloat(); cleanup(); } }, cleanup = () => { document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', key); window.removeEventListener('scroll', sc, true); window.removeEventListener('resize', sc); }, sc = e => { if (!pop.contains(e.target)) { closeFloat(); cleanup(); } };
  setTimeout(() => { document.addEventListener('pointerdown', off, true); document.addEventListener('keydown', key); window.addEventListener('scroll', sc, true); window.addEventListener('resize', sc); }, 0);
};
/** trashBtn(del): the trash icon alone (use it for a delete that sits outside an actions column). */
export const trashBtn = del => {
  const en = getLang() === 'en', t = en ? 'Delete' : 'حذف';
  const b = h('button.ibtn.trash', { type: 'button', title: t, 'aria-label': t, onclick: async () => { if (await askDelete(del.what, del.title, del.msg)) del.run(); } }); b.innerHTML = icon('trash'); return b;
};
export const rowActions = (items, del) => {
  const list = (items || []).filter(Boolean), en = getLang() === 'en';
  const parts = [];
  if (list.length) { const b = h('button.rsel', { type: 'button', 'aria-haspopup': 'menu', onclick: () => floatMenu(b, list) }, h('span', {}, en ? 'Choose action' : 'اختر الإجراء'), h('i.amenu-car')); parts.push(b); }
  if (del) parts.push(trashBtn(del));
  return parts.length ? h('div.acts.racts', {}, ...parts) : h('span.sub', {}, '—');
};
