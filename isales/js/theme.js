/** Colour themes: dark (default), gold, light. Saved on the device (works offline); applied as data-theme on <html> (all colours come from css/tokens.css). */
export const THEMES = ['dark', 'gold', 'light'];
const BAR = { dark: '#141B2E', gold: '#1F1510', light: '#E6EAF2' };
export function getTheme() { let v = null; try { v = localStorage.getItem('isales.theme'); } catch (e) {} return THEMES.includes(v) ? v : 'dark'; }
export function applyTheme(v) {
  if (!THEMES.includes(v)) v = 'dark';
  document.documentElement.dataset.theme = v;
  document.querySelectorAll('meta[name=theme-color]').forEach(m => m.setAttribute('content', BAR[v]));
}
export function setTheme(v) { try { localStorage.setItem('isales.theme', v); } catch (e) {} applyTheme(v); }
applyTheme(getTheme());
