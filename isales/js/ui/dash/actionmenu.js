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
