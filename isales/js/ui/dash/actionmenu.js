import { h } from '../dom.js';
/** actionMenu(label, items): the ONE dashboard component for several secondary actions: a single button with a drop-down list.
 *  items = [{ label, onclick } | null | false]; empty entries are skipped (build them with the permission check), and with no entry left it returns null (no empty button).
 *  The primary action (e.g. "+ إضافة") stays a normal button next to it; both sit at the END of the title row (frame()'s `tools`). */
export const actionMenu = (label, items) => {
  const list = items.filter(Boolean);
  if (!list.length) return null;
  const btn = h('button.btn.sm.amenu-btn', { type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => { floatMenu(btn, list); } }, label, h('i.amenu-car'));
  return h('div.amenu', {}, btn);
};

/** ---- Table / row actions: ONE component for the actions column of every table and list row.
 *  rowActions(items, del): a drop-down button «اختر الإجراء» (all actions except delete) + a trash ICON for delete.
 *  items = [{ label, onclick, href? } | null | false]; an item with `href` opens that link (call, mailto...).
 *  del = { what, title?, msg?, run } | null: the trash icon ALWAYS opens the confirm pop-up (موافق / رجوع) and runs `run()` only after OK.
 *  The list is a floating menu on <body> (not clipped by the table's scroll box), opened under the button and aligned to its END edge (RTL/LTR aware). */
import { icon } from '../icons.js';
import { toast } from '../dialog.js';
import { askDelete } from '../dialog.js';
import { getLang } from '../../i18n.js';
let fl = null, flBtn = null, flClean = null;
/** Runs a menu action inside the tap itself (file pickers / downloads / share sheets need the user's gesture); a failure is shown, never swallowed. */
const run = fn => { try { const r = fn?.(); if (r && r.catch) r.catch(e => { console.error(e); toast(String(e?.message || e), true); }); } catch (e) { console.error(e); toast(String(e?.message || e), true); } };
const closeFloat = () => { flClean?.(); flClean = null; fl?.remove(); fl = null; flBtn?.setAttribute('aria-expanded', 'false'); flBtn?.closest('.amenu')?.classList.remove('open'); flBtn = null; };
/** floatMenu(anchor, items): a small floating list under `anchor`. */
export const floatMenu = (anchor, items) => {
  const again = fl && flBtn === anchor; closeFloat(); if (again) return;
  const list = items.filter(Boolean); if (!list.length) return;
  const rtl = getComputedStyle(anchor).direction === 'rtl';
  const pop = h('div.amenu-pop.float', { role: 'menu' }, ...list.map(it => h(it.href ? 'a.amenu-it' : 'button.amenu-it', it.href ? { href: it.href, target: it.target || null, rel: 'noopener', role: 'menuitem', onclick: () => { closeFloat(); run(it.onclick); } } : { type: 'button', role: 'menuitem', onclick: () => { closeFloat(); run(it.onclick); } }, it.label)));
  document.body.append(pop); fl = pop; flBtn = anchor; anchor.setAttribute('aria-expanded', 'true'); anchor.closest('.amenu')?.classList.add('open');
  const r = anchor.getBoundingClientRect(), w = pop.offsetWidth, hgt = pop.offsetHeight;
  let x = rtl ? r.right - w : r.left; x = Math.max(8, Math.min(x, innerWidth - w - 8));
  let y = r.bottom + 6; if (y + hgt > innerHeight - 8) y = Math.max(8, r.top - hgt - 6);
  pop.style.left = x + 'px'; pop.style.top = y + 'px';
  const off = e => { if (!pop.contains(e.target) && !anchor.contains(e.target)) { closeFloat(); cleanup(); } }, key = e => { if (e.key === 'Escape') { closeFloat(); cleanup(); } }, cleanup = () => { document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', key); window.removeEventListener('scroll', sc, true); window.removeEventListener('resize', sc); }, sc = e => { if (e.target === document || e.target === document.documentElement || e.target === document.body) return; if (!pop.contains(e.target)) { closeFloat(); cleanup(); } };
  flClean = cleanup;
  setTimeout(() => { if (fl !== pop) return; document.addEventListener('pointerdown', off, true); document.addEventListener('keydown', key); window.addEventListener('scroll', sc, true); window.addEventListener('resize', sc); }, 0);
};
/** trashBtn(del): the trash icon alone (use it for a delete that sits outside an actions column). */
export const trashBtn = del => {
  const en = getLang() === 'en', t = en ? 'Delete' : 'حذف';
  const b = h('button.ibtn.trash', { type: 'button', title: t, 'aria-label': t, onclick: async () => { if (await askDelete(del.what, del.title, del.msg)) del.run(); } }); b.innerHTML = icon('trash'); return b;
};
export const rowActions = (items, del, opt = {}) => {
  const list = (items || []).filter(Boolean), en = getLang() === 'en';
  const parts = [];
  if (list.length) { const b = h('button.rsel', { type: 'button', 'aria-haspopup': 'menu', onclick: () => floatMenu(b, list) }, h('span', {}, en ? 'Choose action' : 'اختر الإجراء'), h('i.amenu-car')); parts.push(b); }
  if (del) parts.push(trashBtn(del));
  if (!parts.length) return h('span.sub', {}, '—');
  const row = h('div.acts.racts', {}, ...parts);
  if (!opt.inline || !list.length) return row;
  /* inline: the actions sit side by side as buttons while they fit in the available width; on a narrow space the drop-down comes back */
  const strip = h('div.racts-strip', {}, ...list.map(it => h(it.href ? 'a.btn.sm' : 'button.btn.sm', it.href ? { href: it.href, onclick: () => run(it.onclick) } : { type: 'button', onclick: () => run(it.onclick) }, it.label)), ...(del ? [trashBtn(del)] : []));
  const wrap = h('div.racts-x', {}, strip, row);
  const fit = () => { wrap.classList.remove('wide'); if (!wrap.clientWidth) return; wrap.classList.add('wide'); if (strip.scrollWidth > wrap.clientWidth + 1) wrap.classList.remove('wide'); };
  if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(() => { if (!wrap.isConnected) return ro.disconnect(); fit(); }); ro.observe(wrap); }
  setTimeout(fit, 0);
  return wrap;
};
