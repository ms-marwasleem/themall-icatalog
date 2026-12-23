// Anonymous usage beacon (visits, installs, installed-app launches) for the owner's "Project tracking" page. No personal data: a random device id only.
// ?demo=1 marks the test copy of the catalog (the link given to people who try the test accounts)
try { const d = new URLSearchParams(location.search).get('demo'); if (d === '1') localStorage.setItem('tm.demo', '1'); else if (d === '0') localStorage.removeItem('tm.demo'); } catch (e) {}
const tool = 'c', ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 20);
const vid = ls.get('tm.vid') || (() => { const v = rid(); ls.set('tm.vid', v); return v; })();
const send = (kind, extra = {}) => { if (!location.protocol.startsWith('http')) return; try { const body = JSON.stringify({ tool, kind, vid, lang: document.documentElement.lang === 'en' ? 'en' : 'ar', demo: ls.get('tm.demo') === '1', ...extra }); if (!(navigator.sendBeacon && navigator.sendBeacon('/api/isales/ev', new Blob([body], { type: 'application/json' })))) fetch('/api/isales/ev', { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {}); } catch (e) {} };
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
if (!sessionStorage.getItem('tm.sess')) { sessionStorage.setItem('tm.sess', '1'); const q = new URLSearchParams(location.search); send('visit', { ref: document.referrer, src: q.get('src') || q.get('utm_source') || '' }); if (standalone) send('app'); }
addEventListener('appinstalled', () => send('install'));

// Test copy of the catalog: a small badge so nobody mistakes it for the real one
if (localStorage.getItem('tm.demo') === '1') addEventListener('DOMContentLoaded', () => { const b = document.createElement('div'); b.textContent = 'نسخة تجريبية · DEMO'; b.style.cssText = 'position:fixed;top:6px;left:6px;z-index:99999;padding:3px 10px;border-radius:99px;background:rgba(226,188,112,.92);color:#111;font:600 11px/1.4 sans-serif;pointer-events:none;letter-spacing:.04em'; document.body.append(b); });
