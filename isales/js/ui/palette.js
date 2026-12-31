// The JS side of the design system. Colours live ONLY in css/tokens.css; code asks for them by token name.
//   col('--viz-gold')  -> the resolved colour (hex) for places that cannot use var(): SVG attributes, <canvas>, html2canvas.
//   v('viz-gold')      -> 'var(--viz-gold)' for inline style custom properties and style values.
const cache = new Map();
export const col = name => {
  let c = cache.get(name);
  if (!c) { c = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); if (c) cache.set(name, c); }
  return c;
};
export const v = name => `var(--${name})`;
