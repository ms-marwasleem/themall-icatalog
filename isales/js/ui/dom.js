// Tiny DOM helper: h('div.cls', {onclick}, children...)
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') { for (const [n, x] of Object.entries(v)) { if (n.startsWith('--')) el.style.setProperty(n, x); else el.style[n] = x; } } // CSS variables (--sc …) need setProperty
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(k));
  return el;
}
export const svgNS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(svgNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  kids.flat().forEach(k => k && el.append(k));
  return el;
}
export const clear = el => { while (el.firstChild) el.firstChild.remove(); return el; };
/** animate a number from its current value */
export function countTo(el, to, ms = 600, fmt = v => Math.round(v)) {
  const from = +el.dataset.v || 0; el.dataset.v = to; const t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (to - from) * e); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

const EYE = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0112 5c6.4 0 10 7 10 7a17 17 0 01-3.2 4.1M6.5 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7c1.6 0 3-.4 4.3-1"/><path d="M9.9 9.9a3 3 0 004.2 4.2"/></svg>';
/** Wrap a password <input> with an eye button that shows / hides what was typed. Returns the wrapper element. */
export function pwWrap(input) {
  const b = h('button.pweye', { type: 'button', tabindex: '-1', 'aria-label': 'إظهار كلمة المرور', title: 'إظهار / إخفاء كلمة المرور', html: EYE });
  b.addEventListener('click', () => { const show = input.type === 'password'; input.type = show ? 'text' : 'password'; b.innerHTML = show ? EYE_OFF : EYE; input.focus(); });
  return h('div.pwwrap', {}, input, b);
}
