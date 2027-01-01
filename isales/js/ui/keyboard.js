/** Keeps a modal above the on-screen keyboard (iPhone / iPad Safari and the installed app): while the keyboard is up the overlay follows the VISIBLE part of the screen
 *  (so the dialog shrinks, scrolls inside and its buttons stay in view), and the field being typed in is scrolled to the middle of it. Desktop: nothing changes. */
export function trackKeyboard(bg) {
  const vv = window.visualViewport; if (!vv) return;
  const fit = () => {
    if (!bg.isConnected) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); return; }
    const shrunk = window.innerHeight - vv.height > 80 || vv.offsetTop > 1;
    if (shrunk) Object.assign(bg.style, { top: vv.offsetTop + 'px', left: vv.offsetLeft + 'px', width: vv.width + 'px', height: vv.height + 'px', bottom: 'auto', right: 'auto', inset: vv.offsetTop + 'px auto auto ' + vv.offsetLeft + 'px' });
    else if (bg.style.height) for (const k of ['top', 'left', 'width', 'height', 'bottom', 'right', 'inset']) bg.style[k] = '';
  };
  vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit);
  bg.addEventListener('focusin', e => { if (!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return; [60, 350].forEach(ms => setTimeout(() => { fit(); e.target.scrollIntoView?.({ block: 'center', inline: 'nearest' }); }, ms)); });
}
