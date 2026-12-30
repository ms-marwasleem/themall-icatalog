import { h } from '../dom.js';
import { icon } from '../icons.js';
import { db, isAdmin } from '../../data/db.js';
import { store } from '../../clients.js';
import { norm } from '../../core/text.js';
import { N } from './strings2.js';
import { presetFilter } from './dashnav.js';

/** Quick global search over clients, units and employees. Choosing a result opens that table already filtered on the word. */
export function globalSearch({ user, go, can }) {
  const T = N().search, box = h('div.gs-res'); box.hidden = true;
  const input = h('input.numin.gs-in', { type: 'search', placeholder: T.ph, autocomplete: 'off', 'aria-label': T.ph, oninput: () => run(), onfocus: () => run(), onkeydown: e => { if (e.key === 'Escape') { input.value = ''; run(); input.blur(); } } });
  const group = (title, items) => items.length ? h('div.gs-g', {}, h('div.gs-t', {}, title), ...items) : null;
  const item = (main, sub, tab, key, text) => h('button.gs-i', { type: 'button', onclick: () => { presetFilter(tab, key, text); input.value = ''; box.hidden = true; go(tab); } }, h('b', {}, main), sub ? h('span', {}, sub) : null);
  function run() {
    const q = norm(input.value); if (q.length < 2) { box.hidden = !input.value; box.replaceChildren(input.value ? h('div.gs-n', {}, T.min) : ''); return; }
    const out = [];
    if (can('clients')) { const m = store.list.filter(c => norm([c.name, c.phone, c.email, ...(c.phones || []), ...(c.emails || [])].join(' ')).includes(q)).slice(0, 5); out.push(group(T.clients, m.map(c => item(c.name || c.phone || '—', c.phone || c.email || '', 'clients', 'name', c.name || c.phone || '')))); }
    if (can('units')) { const m = Object.values(db.units).filter(u => norm(u.code).includes(q)).slice(0, 5); out.push(group(T.units, m.map(u => item(u.code, '', 'units', 'code', u.code)))); }
    if (can('employees')) { const m = db.users.filter(u => !u.superAdmin && norm([u.name, u.username, u.email].join(' ')).includes(q)).slice(0, 5); out.push(group(T.staff, m.map(u => item(u.name, u.username, 'employees', 'name', u.name)))); }
    const g = out.filter(Boolean); box.hidden = false; box.replaceChildren(...(g.length ? g : [h('div.gs-n', {}, T.none)]));
  }
  const mag = h('span.gs-ic', { html: icon('search') });
  const root = h('div.gs', {}, input, mag, box);
  // Anything outside the box closes the results and drops focus (so the keyboard closes on phones/tablets)
  const close = () => { box.hidden = true; if (document.activeElement === input) input.blur(); };
  const outside = e => { if (!document.contains(root)) return; if (!root.contains(e.target)) close(); };
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('touchstart', outside, { capture: true, passive: true });
  document.addEventListener('scroll', e => { if (document.contains(root) && !root.contains(e.target) && document.activeElement === input) close(); }, true);
  document.addEventListener('isales:dashtab', close);
  return root;
}
