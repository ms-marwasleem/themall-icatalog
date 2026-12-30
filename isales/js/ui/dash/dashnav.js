/** A search word handed from the global search to the page it opens: the page's table starts filtered on it (taken once). */
let pending = null;
export const presetFilter = (tab, key, text) => { pending = { tab, key, text }; };
export const takePreset = tab => { if (pending && pending.tab === tab) { const p = pending; pending = null; return { [p.key]: p.text }; } return undefined; };
