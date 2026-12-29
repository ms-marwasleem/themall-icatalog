// Texts that only the client web page uses (the shared texts — plan names, units, "down payment"... — come from ../i18n.js).
import { getLang } from '../i18n.js';
const D = {
  ar: {
    title: name => `مقارنة الوحدات المتاحة لمشروع ${name}`,
    sentBy: (rep, date) => `أُرسلت إليك من <b>${rep}</b> — فريق المبيعات · ${date}`, tap: 'اضغط على الوحدة للانتقال لتفاصيلها', dl: 'تنزيل PDF', dlBusy: 'جاري تجهيز الملف…', dlFail: 'تعذر تجهيز الملف، حاول مرة أخرى',
    statusNow: { available: 'متاحة', reserved: 'أصبحت محجوزة', sold: 'أصبحت مباعة' },
    upd: { prices: 'تم تحديث الأسعار', status: 'تم تحديث حالات الوحدات', areas: 'تم تحديث المساحات', plans: 'تم تحديث خطط السداد' },
    note: 'الأسعار استرشادية وقابلة للتغيير', gone: 'هذا الرابط انتهت صلاحيته أو لم يعد متاحًا.', goneHint: 'اطلب من مندوب المبيعات إرسال رابط جديد.', loading: 'جاري تحميل الوحدات…', offline: 'تعذر الاتصال بالإنترنت',
    front: 'الجهة الأمامية للمول', back: 'الجهة الخلفية للمول', up: 'للأعلى', backDash: 'العودة إلى لوحة التحكم', noPlans: 'لا توجد خطط سداد متاحة لهذه الوحدة حاليًا',
    months: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'], date: (d, m, y, M) => `${d} ${M[m]} ${y}`
  },
  en: {
    title: name => `Comparison of available units for ${name}`,
    sentBy: (rep, date) => `Sent to you by <b>${rep}</b> — Sales team · ${date}`, tap: 'Tap a unit to jump to its details', dl: 'Download PDF', dlBusy: 'Preparing the file…', dlFail: 'Could not prepare the file, please try again',
    statusNow: { available: 'Available', reserved: 'Now reserved', sold: 'Now sold' },
    upd: { prices: 'Prices updated', status: 'Unit statuses updated', areas: 'Areas updated', plans: 'Payment plans updated' },
    note: 'Prices are indicative and may change', gone: 'This link has expired or is no longer available.', goneHint: 'Ask the sales representative to send you a new link.', loading: 'Loading the units…', offline: 'Could not connect to the internet',
    front: 'Mall front', back: 'Mall back', up: 'Back to top', backDash: 'Back to the dashboard', noPlans: 'No payment plan is available for this unit right now',
    months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], date: (d, m, y, M) => `${d} ${M[m]} ${y}`
  }
};
export const S = () => D[getLang()];
