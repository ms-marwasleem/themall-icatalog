import { h } from './dom.js';
import { icon } from './icons.js';
import { getLang } from '../i18n.js';

/** "Install app" button. Chrome/Edge/Samsung (beforeinstallprompt) install straight away; other browsers get short steps for their device. Hidden once installed. */
let deferred = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true;
const subs = new Set();
/** Chromium only fires beforeinstallprompt when the app is NOT installed, so no event = already installed (or not installable). Other browsers can't tell, so they rely on the saved flag. */
let related = false;
/** Installed = running as the app, or an earlier install was remembered (cleared again when the browser offers the install prompt, i.e. after an uninstall), or the browser reports our app. */
const installed = () => standalone() || related || localStorage.getItem('isales.installed') === '1';
const canOffer = () => !installed() && (!!deferred || !('onbeforeinstallprompt' in window));
if (standalone()) localStorage.setItem('isales.installed', '1');
if (navigator.getInstalledRelatedApps) navigator.getInstalledRelatedApps().then(a => { if (a && a.length) { related = true; subs.forEach(f => f()); } }).catch(() => { });
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); localStorage.removeItem('isales.installed'); related = false; deferred = e; subs.forEach(f => f()); });
window.addEventListener('appinstalled', () => { deferred = null; localStorage.setItem('isales.installed', '1'); subs.forEach(f => f()); });

function env() {
  const ua = navigator.userAgent, ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua), mac = !ios && /Mac/.test(navigator.platform);
  const browser = /EdgiOS|EdgA|Edg\//.test(ua) ? 'edge' : /FxiOS|Firefox/.test(ua) ? 'firefox' : /CriOS|Chrome/.test(ua) && !/OPR|SamsungBrowser/.test(ua) ? 'chrome' : /SamsungBrowser/.test(ua) ? 'samsung' : /OPR|Opera/.test(ua) ? 'opera' : 'safari';
  return { ios, android, mac, browser };
}
const L = {
  ar: { btn: 'تنزيل التطبيق', big: 'قم بتنزيل <bdi dir="ltr">iSALES</bdi> على جهازك', unBtn: 'إلغاء تثبيت البرنامج', unTitle: 'إزالة iSALES من جهازك',
    un: {
      macChrome: ['وأنت داخل البرنامج: اضغط النقاط الثلاث (⋮) أعلى يمين شريط العنوان واختر «إلغاء تثبيت iSALES» (Uninstall)', 'أو من Finder افتح «التطبيقات» ← «Chrome Apps» وانقل iSALES في سلة المهملات'],
      macEdge: ['وأنت داخل البرنامج: اضغط النقاط الثلاث (⋯) أعلى يمين شريط العنوان واختر «إلغاء التثبيت» (Uninstall)', 'أو من Finder افتح «التطبيقات» ← «Edge Apps» وانقل iSALES في سلة المهملات'],
      macSafari: ['من Finder افتح «التطبيقات» (Applications) أو من Dock', 'اضغط بزر الفأرة الأيمن على iSALES واختر «نقل إلى سلة المهملات» (Move to Trash) — أو اسحبه إلى السلة', 'إن كان في Dock: بزر الفأرة الأيمن ← خيارات ← «إزالة من Dock»'],
      winChrome: ['وأنت داخل البرنامج: اضغط النقاط الثلاث (⋮) أعلى شريط العنوان واختر «إلغاء تثبيت iSALES»', 'أو من قائمة ابدأ: بزر الفأرة الأيمن على iSALES ← «إلغاء التثبيت»'],
      winEdge: ['وأنت داخل البرنامج: اضغط النقاط الثلاث (⋯) أعلى شريط العنوان واختر «إلغاء تثبيت»', 'أو من قائمة ابدأ: بزر الفأرة الأيمن على iSALES ← «إلغاء التثبيت»'],
      ios: ['اضغط مطولًا على أيقونة iSALES في الشاشة الرئيسية', 'اختر «إزالة التطبيق» (Remove App)', 'ثم «حذف من الشاشة الرئيسية» أو «حذف التطبيق»'],
      android: ['اضغط مطولًا على أيقونة iSALES', 'اختر «إلغاء التثبيت» (Uninstall) أو «إزالة»', 'أكّد بـ «موافق»'] },
    title: 'تنزيل iSALES على جهازك', close: 'حسنًا', open: 'افتح الرابط في Safari أولًا',
    steps: {
      iosSafari: ['اضغط زر المشاركة (المربع الذي يحتوي على سهم لأعلى) في شريط Safari', 'مرّر للأسفل واختر «إضافة إلى الشاشة الرئيسية»', 'اضغط «إضافة»'],
      iosOther: ['اضغط زر المشاركة أو القائمة (⋯) في المتصفح', 'اختر «إضافة إلى الشاشة الرئيسية»', 'إن لم تجدها، افتح الرابط في Safari وكرر الخطوات'],
      androidFirefox: ['اضغط القائمة (⋮)', 'اختر «تثبيت» أو «إضافة إلى الشاشة الرئيسية»', 'أكّد بـ «إضافة»'],
      androidOther: ['اضغط القائمة (⋮) في المتصفح', 'اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»', 'أكّد التثبيت'],
      macSafari: ['من قائمة «ملف» (File) في Safari اختر «إضافة إلى Dock»', 'اضغط «إضافة»'],
      desktopChromium: ['ابحث عن أيقونة التثبيت في نهاية شريط العنوان (شاشة يوجد فيها سهم) واضغطها', 'أو من القائمة (⋮) اختر «تثبيت iSALES» أو «حفظ ومشاركة ← تثبيت»', 'أكّد بـ «تثبيت»'],
      desktopFirefox: ['Firefox على الكمبيوتر لا يدعم تثبيت التطبيقات', 'افتح الرابط في Chrome أو Edge أو Safari (ماك) وأكمل من هناك'] } },
  en: { btn: 'Install app', big: 'Install <bdi>iSALES</bdi> on your device', unBtn: 'Uninstall the app', unTitle: 'Remove iSALES from your device',
    un: {
      macChrome: ['Inside the app: click the three dots (⋮) at the top right of the title bar and choose "Uninstall iSALES"', 'Or in Finder open Applications → "Chrome Apps" and move iSALES to the Trash'],
      macEdge: ['Inside the app: click the three dots (⋯) at the top right of the title bar and choose "Uninstall"', 'Or in Finder open Applications → "Edge Apps" and move iSALES to the Trash'],
      macSafari: ['Open Applications in Finder (or find it in the Dock)', 'Right-click iSALES and choose "Move to Trash" (or drag it to the Trash)', 'If it is in the Dock: right-click → Options → "Remove from Dock"'],
      winChrome: ['Inside the app: click the three dots (⋮) in the title bar and choose "Uninstall iSALES"', 'Or in the Start menu: right-click iSALES → "Uninstall"'],
      winEdge: ['Inside the app: click the three dots (⋯) in the title bar and choose "Uninstall"', 'Or in the Start menu: right-click iSALES → "Uninstall"'],
      ios: ['Touch and hold the iSALES icon on the Home Screen', 'Choose "Remove App"', 'Then "Delete from Home Screen" or "Delete App"'],
      android: ['Touch and hold the iSALES icon', 'Choose "Uninstall" or "Remove"', 'Confirm with OK'] },
    title: 'Install iSALES on your device', close: 'OK',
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

function unKey() { const e = env();
  if (e.ios) return 'ios'; if (e.android) return 'android';
  const k = e.browser === 'edge' ? 'Edge' : e.browser === 'safari' ? 'Safari' : 'Chrome';
  return e.mac ? 'mac' + k : 'win' + (k === 'Edge' ? 'Edge' : 'Chrome'); }
export function uninstallDialog() {
  const T = L[getLang() === 'en' ? 'en' : 'ar'], close = () => bg.remove();
  const bg = h('div.sheet-bg', { onclick: e => e.target === bg && close() }, h('div.dlg', {}, h('h3', {}, T.unTitle),
    h('ol.inst', {}, T.un[unKey()].map(x => h('li', {}, x))), h('div.btn-row', {}, h('button.btn.primary', { onclick: close }, T.close))));
  document.body.append(bg);
}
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
export function installButton(cls = 'tbtn.sm', wide = false) {
  const T = L[getLang() === 'en' ? 'en' : 'ar'];
  const b = wide ? h('button.btn.inst-btn.inst-wide', { onclick: install, html: icon('download') + '<span>' + T.big + '</span>' })
    : h('button.' + cls + '.inst-btn', { title: T.btn, 'aria-label': T.btn, onclick: install, html: icon('download') });
  const upd = () => { b.hidden = !canOffer(); }; upd(); subs.add(upd);
  return b;
}

/** Account-page entry: install when running in a browser, uninstall help when running as the installed app. */
export function installEntry() {
  const T = L[getLang() === 'en' ? 'en' : 'ar'];
  const b = h('button.btn.inst-entry', { onclick: install }, T.big.replace(/<[^>]+>/g, ''));
  const e = env(), desktop = !e.ios && !e.android && !matchMedia('(pointer:coarse)').matches, u = desktop ? h('button.linkbtn', { onclick: uninstallDialog }, T.unBtn) : null; // phones/tablets: removing the icon is enough
  const upd = () => { b.hidden = !canOffer(); }; upd(); subs.add(upd);
  return h('div.inst-entry-wrap', {}, b, u);
}
