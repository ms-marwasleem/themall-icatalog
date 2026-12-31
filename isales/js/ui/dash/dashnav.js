/** A search word handed from the global search to the page it opens: the page's table starts filtered on it (taken once). */
let pending = null;
export const presetFilter = (tab, key, text) => { pending = { tab, key, text }; };
export const takePreset = tab => { if (pending && pending.tab === tab) { const p = pending; pending = null; return { [p.key]: p.text }; } return undefined; };
/** Entering a tab always shows it from the top in its default state: every page with state kept between draws (filters, view modes, open panels, selections) registers a reset here, and the dashboard calls resetTabs() on every tab change (index.js open()). */
const resets = [];
export const onTabReset = fn => { resets.push(fn); };
export const resetTabs = () => resets.forEach(f => f());
/** Shortcut registry: the dashboard registers how to open a tab and which tabs this user may open; empty states and notes use goLink() (layout.js) to send the user to the page where the thing is edited. */
export const nav = { go: null, can: () => false };
export const setNav = (go, can) => { nav.go = go; nav.can = can; };
