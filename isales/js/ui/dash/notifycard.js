import { h } from '../dom.js';
import { getLang } from '../../i18n.js';
import { toast } from '../dialog.js';
import { pushState, enablePush, disablePush, testPush } from '../../notify.js';

const L = {
  ar: { title: 'الإشعارات', on: 'الإشعارات مفعّلة على هذا الجهاز: متابعات ومهام متأخرة، عميل منقول إليك، وطلب جديد من iCATALOG.', off: 'فعّل الإشعارات ليصلك تنبيه بالمتابعات والمهام المتأخرة وبالطلبات الجديدة، مع رقم أحمر على أيقونة التطبيق.',
    install: 'لتفعيل الإشعارات على الآيفون أو الآيباد، ثبّت التطبيق على الشاشة الرئيسية أولًا (iOS 16.4 فأعلى) ثم افتحه من أيقونته.', denied: 'الإشعارات محظورة لهذا التطبيق. فعّلها من إعدادات الجهاز أو المتصفح ثم أعد المحاولة.', unsupported: 'هذا الجهاز أو المتصفح لا يدعم الإشعارات.', server: 'الإشعارات متاحة عند الدخول بحساب حقيقي.',
    enable: 'تفعيل الإشعارات', disable: 'إيقاف الإشعارات', test: 'إرسال إشعار تجريبي', doneOn: 'تم تفعيل الإشعارات', doneOff: 'تم إيقاف الإشعارات', fail: 'تعذر تفعيل الإشعارات، حاول مرة أخرى', sent: 'أُرسل الإشعار التجريبي', none: 'لم يُرسل الإشعار: لا يوجد جهاز مسجل' },
  en: { title: 'Notifications', on: 'Notifications are on for this device: overdue follow-ups and tasks, a client transferred to you, and new iCATALOG requests.', off: 'Turn notifications on to be alerted about overdue follow-ups and tasks and new requests, with a red number on the app icon.',
    install: 'On iPhone or iPad, add the app to the Home Screen first (iOS 16.4 or later), then open it from its icon.', denied: 'Notifications are blocked for this app. Allow them in the device or browser settings, then try again.', unsupported: 'This device or browser does not support notifications.', server: 'Notifications are available with a real account.',
    enable: 'Turn on notifications', disable: 'Turn off notifications', test: 'Send a test notification', doneOn: 'Notifications are on', doneOff: 'Notifications are off', fail: 'Could not turn on notifications, try again', sent: 'Test notification sent', none: 'Not sent: no device is registered' }
};
/** «الإشعارات» card on the account page: one button to turn notifications on / off for THIS device. */
export function notifyCard() {
  const T = L[getLang() === 'en' ? 'en' : 'ar'], box = h('div.card2');
  const paint = async () => {
    const st = await pushState(), msg = st === 'on' ? T.on : st === 'off' ? T.off : T[st] || T.unsupported;
    box.replaceChildren(h('h4', {}, T.title), h('p.sub', {}, msg),
      st === 'off' ? h('button.pill', { onclick: async () => { const r = await enablePush(); toast(r === 'on' ? T.doneOn : r === 'denied' ? T.denied : T.fail, r !== 'on'); paint(); } }, T.enable) : null,
      st === 'on' ? h('div.acts', {}, h('button.pill', { onclick: async () => { const r = await testPush(); toast(r.sent ? T.sent : T.none, !r.sent); } }, T.test), h('button.pill', { onclick: async () => { await disablePush(); toast(T.doneOff); paint(); } }, T.disable)) : null);
  };
  paint(); return box;
}
