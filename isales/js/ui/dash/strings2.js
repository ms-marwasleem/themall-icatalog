import { getLang } from '../../i18n.js';
// Texts of the grouped dashboard: sections, inner tabs, search, role overviews, conversion statistics, message templates (formal Arabic / English).
const D = {
  ar: {
    sec: { overview: 'إحصائيات', crm: 'CRM', project: 'المشروع', team: 'الفريق والإدارة' },
    tab: { sperf: 'أداء المبيعات', sunits: 'الوحدات', squotes: 'عروض الأسعار', sclients: 'العملاء', conv: 'إحصائيات التحويل', pricing: 'الخطط وأسعار المتر', settings: 'الإعدادات' },
    search: { ph: 'بحث عام: عميل، وحدة، موظف…', clients: 'العملاء', units: 'الوحدات', staff: 'الموظفون', none: 'لا توجد نتائج', min: 'اكتب حرفين على الأقل' },
    pricing: { plans: 'خطط السداد', ppm: 'سعر المتر', custom: 'الخطة المخصصة' },
    conv: { intro: 'تُحسب النسب من عملاء الفترة المحددة. «محتملون» هم العملاء الجدد ومن جرى التواصل معهم قبل إرسال عرض سعر، و«فرص بيع» هم من وصلوا إلى مرحلة عرض السعر وما بعدها.',
      lead: 'عملاء محتملون', opp: 'فرص بيع', sold: 'تعاقدات', lost: 'خسائر', all: 'إجمالي العملاء', rateOpp: 'نسبة التحويل إلى فرصة بيع', rateSold: 'نسبة التحويل إلى تعاقد', rateQuote: 'من عرض السعر إلى تعاقد',
      funnel: 'مراحل البيع', byEmp: 'أداء كل موظف', emp: 'الموظف', pie: 'توزيع العملاء حسب المرحلة', empty: 'لا يوجد عملاء في الفترة المحددة', noAccess: 'لا تملك صلاحية عرض هذه الإحصائيات.' },
    ovr: { gm: 'المدير العام', sm: 'مدير المبيعات', rep: 'موظف المبيعات',
      funnel: 'مسار العملاء ونسب التحويل', team: 'مقارنة الفريق', approvals: 'موافقات بانتظار القرار', recent: 'آخر النشاط', perEmp: 'أداء كل موظف', overdue: 'متابعات متأخرة', unanswered: 'طلبات كتالوج لم يُردّ عليها', unopened: 'عروض أسعار لم تُفتح',
      myTasks: 'مهامي اليوم', myFollow: 'عملائي المحتاجون إلى متابعة', myHot: 'عملائي الساخنون', myQuotes: 'عروضي الأخيرة وفتحها', myReq: 'طلبات كتالوج يمكنني استلامها', myNums: 'أرقامي', none: 'لا يوجد', open: 'فتح', times: n => `فُتح ${n} مرة`, notOpened: 'لم يُفتح', due: 'اليوم', late: 'متأخرة', sent: 'عروض أُرسلت', opened: 'عروض فُتحت', clients: 'عملاء', sold: 'تعاقدات' },
    cst: { load: 'جارٍ تحميل العملاء…', steps: 'نسبة الانتقال بين المراحل', split: 'محتملون وفعليون وخسائر', temp: 'درجة الاهتمام (ساخن / دافئ / بارد)', late: 'متابعات متأخرة', noLate: 'لا توجد متابعات متأخرة', openCrm: 'فتحها في العملاء' },
    ustat: { noFloors: 'لا توجد أدوار معرّفة للمشروع.', floors: 'حسب الأدوار', phases: 'حسب المراحل', all: 'الكل', noPhase: 'بدون مرحلة' },
    go: { phases: 'الانتقال إلى مراحل الطرح', ppm: 'الانتقال إلى سعر المتر', plans: 'الانتقال إلى خطط السداد', project: 'الانتقال إلى بيانات المشروع', units: 'الانتقال إلى الوحدات', employees: 'الانتقال إلى الموظفين', locations: 'الانتقال إلى المواقع' },
    set: { intro: 'الإعدادات العامة التي يعتمدها جميع الموظفين ما لم يعدّل الموظف نسخته الخاصة من حسابه.' },
    tp: { mineTitle: 'قوالب رسائلي', mineIntro: 'عدّل صياغة رسائلك الخاصة. إن لم تعدّلها تُستخدم النسخة الأصلية التي حددها المدير العام.', defTitle: 'القوالب الافتراضية للرسائل', defIntro: 'الصياغة التي يستخدمها كل موظف ما لم يعدّل قالبه من صفحة حسابه.',
      waMine: 'رسائل المتابعة عبر واتساب', waDef: 'رسائل المتابعة عبر واتساب (الافتراضية)', quoteWa: 'رسالة إرسال عرض السعر عبر واتساب', quoteMail: 'رسالة إرسال عرض السعر عبر البريد الإلكتروني', custom: 'معدّل', original: 'الأصلي', reset: 'رجوع للأصلي', resetTitle: 'الرجوع للأصلي', resetMsg: 'سيُحذف قالبك الخاص وتُستخدم النسخة الأصلية. هل تريد المتابعة؟', lang: { ar: 'العربية', en: 'English' },
      quoteVars: 'المتغيرات: {name} اسم العميل، {project} اسم المشروع، {count} عدد الوحدات، {link} رابط العرض، {employee} اسم الموظف. اترك الحقل فارغًا لاستخدام الصياغة الأصلية.' }
  },
  en: {
    sec: { overview: 'Statistics', crm: 'Clients & sales', project: 'Project', team: 'Team & admin' },
    tab: { sperf: 'Sales performance', sunits: 'Units', squotes: 'Price quotes', sclients: 'Clients', conv: 'Conversion statistics', pricing: 'Plans & price per m²', settings: 'Settings' },
    search: { ph: 'Search: client, unit, employee…', clients: 'Clients', units: 'Units', staff: 'Staff', none: 'No results', min: 'Type at least two characters' },
    pricing: { plans: 'Payment plans', ppm: 'Price per m²', custom: 'Custom plan' },
    conv: { intro: '“Prospects” are new clients and those contacted before a quote was sent; “Sales opportunities” reached the quote stage or later.',
      lead: 'Prospects', opp: 'Sales opportunities', sold: 'Contracts', lost: 'Lost', all: 'All clients', rateOpp: 'Conversion to opportunity', rateSold: 'Conversion to contract', rateQuote: 'Quote to contract',
      funnel: 'Sales stages', byEmp: 'Each employee', emp: 'Employee', pie: 'Clients by stage', empty: 'No clients in this period', noAccess: 'You do not have permission to see these statistics.' },
    ovr: { gm: 'General manager', sm: 'Sales manager', rep: 'Sales rep',
      funnel: 'Client funnel & conversion', team: 'Team comparison', approvals: 'Approvals awaiting a decision', recent: 'Recent activity', perEmp: 'Each employee', overdue: 'Overdue follow-ups', unanswered: 'Unanswered catalog requests', unopened: 'Unopened quotes',
      myTasks: 'My tasks today', myFollow: 'My clients needing follow-up', myHot: 'My hot clients', myQuotes: 'My recent quotes and opens', myReq: 'Catalog requests I can take', myNums: 'My numbers', none: 'None', open: 'Open', times: n => `Opened ${n}×`, notOpened: 'Not opened', due: 'Today', late: 'Overdue', sent: 'Quotes sent', opened: 'Quotes opened', clients: 'Clients', sold: 'Contracts' },
    cst: { load: 'Loading clients…', steps: 'Conversion between stages', split: 'Prospects, opportunities and lost', temp: 'Interest level (hot / warm / cold)', late: 'Overdue follow-ups', noLate: 'No overdue follow-ups', openCrm: 'Open in Clients' },
    ustat: { noFloors: 'No floors are defined for the project.', floors: 'By floors', phases: 'By phases', all: 'All', noPhase: 'No phase' },
    go: { phases: 'Go to launch phases', ppm: 'Go to price per m²', plans: 'Go to payment plans', project: 'Go to project data', units: 'Go to units', employees: 'Go to employees', locations: 'Go to locations' },
    set: { intro: 'Company-wide settings used by every employee unless he edits his own copy in his account.' },
    tp: { mineTitle: 'My message templates', mineIntro: 'Edit the wording of your own messages. If you do not, the original wording set by the general manager is used.', defTitle: 'Default message templates', defIntro: 'The wording every employee uses unless he edits his own template from his account page.',
      waMine: 'WhatsApp follow-up messages', waDef: 'WhatsApp follow-up messages (default)', quoteWa: 'Quote message sent by WhatsApp', quoteMail: 'Quote message sent by e-mail', custom: 'Edited', original: 'Original', reset: 'Back to original', resetTitle: 'Back to the original', resetMsg: 'Your own template will be deleted and the original used. Continue?', lang: { ar: 'Arabic', en: 'English' },
      quoteVars: 'Variables: {name} client name, {project} project, {count} number of units, {link} quote link, {employee} employee name. Leave empty to use the original wording.' }
  }
};
export const N = () => D[getLang() === 'en' ? 'en' : 'ar'];
