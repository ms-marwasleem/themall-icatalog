/** Colour themes: dark (default), gold, light. Saved on the device (works offline); applied as data-theme on <html> (all colours come from css/tokens.css). */
export const THEMES = ['dark', 'light'];
export function getTheme() { let v = null; try { v = localStorage.getItem('isales.theme'); } catch (e) {} return THEMES.includes(v) ? v : 'dark'; }
export function applyTheme(v) {
  if (!THEMES.includes(v)) v = 'dark';
  document.documentElement.dataset.theme = v;
  const bar = getComputedStyle(document.documentElement).getPropertyValue('--bg-bottom').trim();   // the page colour of the theme (tokens.css)
  document.querySelectorAll('meta[name=theme-color]').forEach(m => m.setAttribute('content', bar));
}
export function setTheme(v) { try { localStorage.setItem('isales.theme', v); } catch (e) {} applyTheme(v); }
applyTheme(getTheme());
