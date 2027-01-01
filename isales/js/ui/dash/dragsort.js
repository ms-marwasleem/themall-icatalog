/** dragSort(container, { item, handle, onDrop }): finger / mouse drag-and-drop reordering for a list or a grid.
 *  `item` = selector of the draggable children (each with data-id); `handle` = selector of the grip inside an item (default: the whole item).
 *  While dragging, the item moves through the DOM under the pointer; on release onDrop(ids) receives the new order (only when it changed). */
export function dragSort(container, { item, handle, onDrop }) {
  container.addEventListener('pointerdown', e => {
    if (e.button > 0) return;
    const grip = handle ? e.target.closest(handle) : e.target, el = grip && e.target.closest(item);
    if (!el || !container.contains(el) || (!handle && e.target.closest('button,a,input,select,textarea'))) return;
    const ids = () => [...container.children].filter(c => c.matches(item)).map(c => c.dataset.id), before = ids().join('|');
    let moved = false;
    const move = ev => {
      ev.preventDefault(); if (!moved) { moved = true; el.classList.add('dragging'); document.body.classList.add('dsorting'); }
      const t = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(item);
      if (t && t !== el && container.contains(t)) { const after = el.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING; after ? t.after(el) : t.before(el); }
    };
    const end = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
      el.classList.remove('dragging'); document.body.classList.remove('dsorting'); if (moved && ids().join('|') !== before) onDrop(ids()); };
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  });
}
