/** Entering a tab always shows it from the top in its default state: every page with state kept between draws (filters, view modes, open panels, selections) registers a reset here, and the dashboard calls resetTabs() on every tab change (index.js open()). */
const resets = [];
export const onTabReset = fn => { resets.push(fn); };
export const resetTabs = () => resets.forEach(f => f());
/** Shortcut registry: the dashboard registers how to open a tab and which tabs this user may open; empty states and notes use goLink() (layout.js) to send the user to the page where the thing is edited. */
export const nav = { go: null, can: () => false };
export const setNav = (go, can) => { nav.go = go; nav.can = can; };
/** A client to open as soon as the clients page is shown (e.g. from a catalog request): the requester calls setWantedClient(id) then goes to the tab. */
let wanted = null;
export const setWantedClient = id => { wanted = id; };
export const takeWantedClient = () => { const i = wanted; wanted = null; return i; };
