/** The page itself must never move: it is a fixed full-screen app. On iPad a sideways scroll of the (overflow:hidden) page, or a viewport left stale after the app sat idle, leaves a white strip at the screen edge.
 *  This guard puts the page back at 0,0 whenever it drifts, and re-applies the viewport when the layout width no longer matches the screen (after idle, on return, on rotation, on resize). */
const root = document.documentElement;
const home = () => { for (const e of [root, document.body]) { if (e.scrollLeft) e.scrollLeft = 0; if (e.scrollTop) e.scrollTop = 0; } if (window.scrollX || window.scrollY) window.scrollTo(0, 0); };
let fixing = false;
const viewport = () => {
  const vv = window.visualViewport, meta = document.querySelector('meta[name=viewport]');
  const bad = root.clientWidth && Math.abs(root.clientWidth - window.innerWidth) > 1 || (vv && (Math.abs(vv.scale - 1) > .01 || Math.abs(vv.offsetLeft) > 1 || Math.abs(vv.width - window.innerWidth) > 1));
  if (!bad || fixing || !meta) return;
  fixing = true; const c = meta.getAttribute('content'); meta.setAttribute('content', c + ',x=1'); // any change makes the browser lay the page out again at the real screen size
  requestAnimationFrame(() => { meta.setAttribute('content', c); home(); setTimeout(() => { fixing = false; }, 400); });
};
const check = () => { home(); viewport(); };
document.addEventListener('scroll', e => { const t = e.target; if (t === document || t === root || t === document.body) home(); }, true);
['resize', 'orientationchange', 'pageshow', 'focus', 'online'].forEach(ev => window.addEventListener(ev, () => { check(); setTimeout(check, 350); }));
document.addEventListener('visibilitychange', () => { if (!document.hidden) { check(); setTimeout(check, 350); } });
window.visualViewport?.addEventListener('resize', check);
document.addEventListener('pointerup', () => setTimeout(check, 120), true); // after any tap / tab switch
