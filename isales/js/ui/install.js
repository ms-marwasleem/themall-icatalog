import { h } from './dom.js';
import { icon } from './icons.js';
import { getLang } from '../i18n.js';

/** "Install app" button. Chrome/Edge/Samsung (beforeinstallprompt) install straight away; other browsers get short steps for their device. Hidden once installed. */
let deferred = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true;
const subs = new Set();
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; subs.forEach(f => f()); });
window.addEventListener('appinstalled', () => { deferred = null; localStorage.setItem('isales.installed', '1'); subs.forEach(f => f()); });

function env() {
  const ua = navigator.userAgent, ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua), mac = !ios && /Mac/.test(navigator.platform);
  const browser = /EdgiOS|EdgA|Edg\//.test(ua) ? 'edge' : /FxiOS|Firefox/.test(ua) ? 'firefox' : /CriOS|Chrome/.test(ua) && !/OPR|SamsungBrowser/.test(ua) ? 'chrome' : /SamsungBrowser/.test(ua) ? 'samsung' : /OPR|Opera/.test(ua) ? 'opera' : 'safari';
  return { ios, android, mac, browser };
}
const L = {
  ar: { btn: 'تنزيل التطبيق', title: 'تنزيل iSALES على جهازك', close: 'تمام', open: 'افتح الرابط في Safari الأول',
    steps: {
      iosSafari: ['اضغط زرار المشاركة (المربع اللي فيه سهم لفوق) في شريط Safari', 'مرّر لتحت واختار «إضافة إلى الشاشة الرئيسية»', 'اضغط «إضافة»'],
      iosOther: ['اضغط زرار المشاركة أو القائمة (⋯) في المتصفح', 'اختار «إضافة إلى الشاشة الرئيسية»', 'لو ما لقيتهاش، افتح الرابط في Safari وكرر الخطوات'],
      androidFirefox: ['اضغط القائمة (⋮)', 'اختار «تثبيت» أو «إضافة إلى الشاشة الرئيسية»', 'أكّد بـ «إضافة»'],
      androidOther: ['اضغط القائمة (⋮) في المتصفح', 'اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»', 'أكّد التثبيت'],
      macSafari: ['من قائمة «ملف» (File) في Safari اختار «إضافة إلى Dock»', 'اضغط «إضافة»'],
      desktopChromium: ['دوّر على أيقونة التثبيت في آخر شريط العنوان (شاشة فيها سهم) واضغطها', 'أو من القائمة (⋮) اختار «تثبيت iSALES» أو «حفظ ومشاركة ← تثبيت»', 'أكّد بـ «تثبيت»'],
      desktopFirefox: ['Firefox على الكمبيوتر ما بيدعمش تثبيت التطبيقات', 'افتح الرابط في Chrome أو Edge أو Safari (ماك) وكمّل من هناك'] } },
  en: { btn: 'Install app', title: 'Install iSALES on your device', close: 'OK',
    steps: {
      iosSafari: ['Tap the Share button (square with an up arrow) in Safari', 'Scroll down and choose "Add to Home Screen"', 'Tap "Add"'],
      iosOther: ['Tap the Share button or the menu (⋯) in the browser', 'Choose "Add to Home Screen"', 'If it is missing, open the link in Safari and repeat'],
      androidFirefox: ['Tap the menu (⋮)', 'Choose "Install" or "Add to Home screen"', 'Confirm with "Add"'],
      androidOther: ['Tap the browser menu (⋮)', 'Choose "Install app" or "Add to Home screen"', 'Confirm the install'],
      macSafari: ['In Safari choose File → "Add to Dock"', 'Click "Add"'],
      desktopChromium: ['Look for the install icon at the end of the address bar (screen with an arrow) and click it', 'Or open the menu (⋮) and choose "Install iSALES" or "Save and share → Install"', 'Confirm with "Install"'],
      desktopFirefox: ['Firefox on desktop cannot install apps', 'Open the link in Chrome, Edge or Safari (Mac) and continue there'] } }
};
function stepsKey() { const e = env();
  if (e.ios) return e.browser === 'safari' ? 'iosSafari' : 'iosOther';
  if (e.android) return e.browser === 'firefox' ? 'androidFirefox' : 'androidOther';
  if (e.mac && e.browser === 'safari') return 'macSafari';
  return e.browser === 'firefox' ? 'desktopFirefox' : 'desktopChromium'; }

export function installDialog() {
  const T = L[getLang() === 'en' ? 'en' : 'ar'], close = () => bg.remove();
  const bg = h('div.sheet-bg', { onclick: e => e.target === bg && close() }, h('div.dlg', {}, h('h3', {}, T.title),
    h('ol.inst', {}, T.steps[stepsKey()].map(x => h('li', {}, x))), h('div.btn-row', {}, h('button.btn.primary', { onclick: close }, T.close))));
  document.body.append(bg);
}
async function install() {
  if (deferred) { const d = deferred; deferred = null; subs.forEach(f => f()); d.prompt(); try { await d.userChoice; } catch { } return; }
  installDialog();
}
/** Returns a button that hides itself when the app is already installed/standalone. `cls` = extra classes. */
export function installButton(cls = 'tbtn.sm') {
  const T = L[getLang() === 'en' ? 'en' : 'ar'];
  const b = h('button.' + cls + '.inst-btn', { title: T.btn, 'aria-label': T.btn, onclick: install, html: icon('download') });
  const upd = () => { b.hidden = standalone(); }; upd(); subs.add(upd);
  return b;
}
