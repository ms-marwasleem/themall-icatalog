// Notifications of the installed app: permission + Web Push subscription of THIS device (the server keeps one row per device), and the red number on the app icon.
import { api } from './sync.js';
import { mode } from './data/db.js';

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const b64uToBytes = s => { const t = s.replace(/-/g, '+').replace(/_/g, '/'), b = atob(t + '='.repeat((4 - t.length % 4) % 4)); return Uint8Array.from(b, c => c.charCodeAt(0)); };
const reg = () => navigator.serviceWorker?.ready;

/** 'unsupported' | 'install' (iPhone / iPad: add to the Home Screen first) | 'server' (not a real account) | 'denied' | 'off' | 'on' */
export async function pushState() {
  if (!mode.server) return 'server';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return isIos() && !standalone() ? 'install' : 'unsupported';
  if (isIos() && !standalone()) return 'install';
  if (Notification.permission === 'denied') return 'denied';
  const sub = await (await reg())?.pushManager.getSubscription().catch(() => null);
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}
/** Asks for permission and registers this device. Resolves 'on' or an error code ('denied', 'nokey', 'fail'). */
export async function enablePush() {
  const st = await pushState(); if (!['off', 'on'].includes(st)) return st;
  const perm = await Notification.requestPermission(); if (perm !== 'granted') return 'denied';
  const k = await api('/push/key', undefined, 'GET'); if (!k.key) return 'nokey';
  const r = await reg(); let sub = await r.pushManager.getSubscription();
  if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(k.key) }).catch(() => null);
  if (!sub) return 'fail';
  const j = sub.toJSON(), res = await api('/push/subscribe', { endpoint: j.endpoint, keys: j.keys });
  return res.ok ? 'on' : 'fail';
}
export async function disablePush() {
  const sub = await (await reg())?.pushManager.getSubscription(); if (!sub) return;
  await api('/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe().catch(() => {});
}
export const testPush = () => api('/push/test', {});
/** Red number on the app icon (Badging API: installed app on Android / desktop / iOS 16.4+). 0 clears it. */
export const setBadge = n => { try { if (n > 0) navigator.setAppBadge?.(n); else navigator.clearAppBadge?.(); } catch { /* not supported */ } };
