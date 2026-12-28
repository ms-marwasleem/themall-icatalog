/* Auto-update for installed apps (iCATALOG + iSALES).
 * Build writes the real id into BUILD below, into sw.js and into version.json (one id per deploy).
 * 1. Detect: ask the server for the newest id (on open, every 5 min, on return to the app, when back online).
 * 2. Prepare: tell the service worker to fetch the new files (so offline keeps working), then wait until it takes over.
 * 3. Apply: reload only at a safe moment - screen change, return to the app, or idle - never while the user is typing,
 *    a dialog is open or a field is half-filled. The app can save/restore its in-memory work around the reload (hooks). */
(function () {
  var BUILD = '__BUILD_ID__';
  if (window.AppUpdater || !/^https?:$/.test(location.protocol)) return;
  var S = sessionStorage, pending = null, ready = false, hadController = !!(navigator.serviceWorker && navigator.serviceWorker.controller), lastCheck = 0, lastInput = Date.now(), bannerT = null, reloading = false;
  var U = window.AppUpdater = { build: BUILD, hooks: {} };
  function tryKey() { return 'upd.try.' + (pending || ''); }

  function defaultSafe() {
    var d = document;
    if (d.querySelector('.sheet-bg,.slpop,[role=dialog],dialog[open]')) return false;
    var a = d.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'button' && a.type !== 'checkbox' && a.type !== 'radio') return false;
    var f = d.querySelectorAll('input:not([type=button]):not([type=checkbox]):not([type=radio]):not([type=range]),textarea');
    for (var i = 0; i < f.length; i++) if (f[i].value !== f[i].defaultValue && f[i].value !== '') return false;
    return true;
  }
  function safe() { try { return (U.hooks.safe ? U.hooks.safe() : true) && defaultSafe(); } catch (e) { return false; } }

  function apply(force) {
    if (!ready || reloading) return false;
    if (!force && !safe()) return false;
    if (S.getItem(tryKey())) return false;          // already reloaded once for this version and it did not help: never loop
    reloading = true;
    try { S.setItem(tryKey(), '1'); S.setItem('upd.done', '1'); if (U.hooks.save) U.hooks.save(); } catch (e) {}
    location.reload();
    return true;
  }
  U.transition = function () { if (ready) setTimeout(function () { apply(false); }, 0); };   // the app calls this when the user moves to another screen
  U.applyNow = function () { apply(true); };

  function showBanner() {
    if (document.getElementById('upd-banner') || !ready) return;
    var b = document.createElement('div'); b.id = 'upd-banner'; b.dir = 'rtl';
    b.style.cssText = 'position:fixed;z-index:2147483000;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 70px);transform:translateX(-50%);display:flex;gap:10px;align-items:center;padding:8px 14px;border-radius:22px;background:#1d2640;color:#fff;font:500 13px system-ui,sans-serif;border:1px solid #c9a96a;box-shadow:0 6px 24px rgba(0,0,0,.4)';
    var t = document.createElement('span'); t.textContent = 'يتوفّر تحديث جديد للتطبيق';
    var k = document.createElement('button'); k.textContent = 'تحديث الآن';
    k.style.cssText = 'border:0;border-radius:14px;padding:5px 12px;background:#c9a96a;color:#141b2e;font:600 13px system-ui,sans-serif;cursor:pointer';
    k.onclick = function () { apply(true); };
    b.append(t, k); document.body.appendChild(b);
  }
  function markReady() {
    if (ready) return; ready = true; apply(false);
    clearTimeout(bannerT); bannerT = setTimeout(function () { if (!reloading) showBanner(); }, 90000);
  }

  function check(force) {
    var now = Date.now(); if (!force && now - lastCheck < 30000) return; lastCheck = now;
    if (navigator.onLine === false) return;
    fetch('/api/version?t=' + now, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.v || j.v === BUILD) return;
      pending = j.v;
      if (!('serviceWorker' in navigator)) { markReady(); return; }
      return navigator.serviceWorker.getRegistration().then(function (reg) {
        if (!reg) { markReady(); return; }
        return reg.update().catch(function () {});     // downloads the new service worker, which saves the new files; controllerchange fires when it takes over
      });
    }).catch(function () {});
  }

  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('controllerchange', function () { if (hadController) { if (!pending) pending = 'sw'; markReady(); } hadController = true; });
  ['pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(function (e) { addEventListener(e, function () { lastInput = Date.now(); }, { passive: true, capture: true }); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { check(false); if (ready) apply(false); } });
  addEventListener('focus', function () { check(false); });
  addEventListener('online', function () { check(true); });
  addEventListener('pageshow', function (e) { if (e.persisted) check(true); });
  setInterval(function () { if (!document.hidden) check(false); }, 300000);
  setInterval(function () { if (ready && Date.now() - lastInput > 60000) apply(false); }, 15000);   // idle for a minute: safe to refresh quietly
  setTimeout(function () { check(true); }, 3000);

  if (S.getItem('upd.done')) {            // just updated: tell the user, briefly
    S.removeItem('upd.done');
    addEventListener('DOMContentLoaded', function () { setTimeout(function () {
      var m = document.createElement('div'); m.dir = 'rtl'; m.textContent = 'تم تحديث التطبيق إلى أحدث نسخة';
      m.style.cssText = 'position:fixed;z-index:2147483000;left:50%;top:calc(env(safe-area-inset-top,0px) + 12px);transform:translateX(-50%);padding:7px 16px;border-radius:18px;background:#1d2640;color:#c9a96a;font:500 13px system-ui,sans-serif;border:1px solid #c9a96a66;transition:opacity .5s';
      document.body.appendChild(m); setTimeout(function () { m.style.opacity = '0'; setTimeout(function () { m.remove(); }, 600); }, 3000);
    }, 600); });
  }
})();
