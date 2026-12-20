const D = {
  ar: {
    home: 'الرئيسية', gallery: 'معرض الصور', location: 'موقع المشروع', floors: 'الأدوار', calc: 'الحاسبة',
    available: 'متاحة', reserved: 'محجوزة', sold: 'مباعة',
    floorNames: { G: 'الدور الأرضي', '1': 'الدور الأول' },
    unit: 'وحدة', units: 'وحدة', unitsN: n => `${n} وحدة`, areasFrom: (a, b) => `مساحات من ${a} لـ ${b} متر`,
    services: 'الخدمات', restrooms: 'دورات مياه', prayer: 'مصلى', escalators: 'سلالم كهربا',
    tapUnit: 'دوس على أي وحدة تظهر بياناتها',
    area: 'المساحة', dims: 'الأبعاد (م)', position: 'الموقع', front: 'أمامي', back: 'خلفي',
    priceAndPlans: 'السعر وخطط السداد', addShort: 'إضافة للمختارة', inShort: 'في المختارة ✓', sendClient: 'إرسال للعميل',
    egp: 'ج.م', meter: 'متر', m2: 'م²', pricePerM: 'سعر المتر', plans: 'خطط السداد', cash: 'كاش', years: n => `${n} سنين`, down: 'المقدم', installment: 'القسط',
    discount: p => `خصم ${p}%`, downPct: p => `مقدم ${p}%`, monthly: 'شهري', quarterly: 'ربع سنوي', semi: 'نصف سنوي',
    shortlist: 'المختارة', toCompare: n => `${n} وحدات للمقارنة`, email: 'إيميل', whatsapp: 'واتساب', emptyShort: 'لسه ما اخترتش وحدات.\nدوس «إضافة للمختارة» على أي وحدة.',
    comparison: 'مقارنة الوحدات المختارة', plan: 'خطة السداد', floor: 'الدور', price: 'السعر', activity: 'النشاط', matching: n => `${n} وحدة مناسبة`, allUnits: 'كل الوحدات', all: 'الكل',
    unitCol: 'الوحدة', payYears: 'سنين السداد', actNames: { shop: 'محل', restaurant: 'مطعم', office: 'مكتب', clothes: 'ملابس', homeware: 'أدوات منزلية', electronics: 'أدوات كهربائية', mobiles: 'موبايلات' },
    million: 'مليون', status: 'الحالة', setStatus: 'تغيير الحالة', noPerm: 'بدون صلاحية تغيير الحالة',
    nearby: 'أماكن قريبة', by_car: (d, m) => `${d} كم · ${m} دقايق بالعربية`, tagline: 'مول تجاري إداري', sent: 'تم الفتح للإرسال ✓', close: 'إغلاق', sendWa: 'ابعت على واتساب', savePdf: 'حفظ PDF (قريبًا)',
    stat_floors: 'أدوار', stat_units: 'وحدة تجارية', stat_wc: 'دورة مياه', stat_fountain: 'نافورة راقصة', roleManager: 'مدير مبيعات',
    fst: { available: 'متاح', reserved: 'محجوز', sold: 'مباع' }, unitStatuses: 'حالات الوحدات', actsAvail: 'النشاطات المتاحة',
    customPlan: 'عمل خطة مخصصة', customShort: 'مخصصة', customTitle: 'خطة مخصصة', backPlans: 'رجوع للخطط', yearsLbl: 'عدد السنين', freqLbl: 'نظام القسط', extraLbl: 'دفعة إضافية', extraAmt: 'قيمة الدفعة', none: 'بدون', total: 'الإجمالي',
    extraKind: { yearly: 'سنوية', semi: 'نصف سنوية', quarterly: 'ربع سنوية' }, extraN: (n, k, a) => `${n} دفعة ${k} × ${Math.round(a).toLocaleString('en-US')}`,
    account: 'حسابي', roleName: { manager: 'مدير مبيعات' }, statusPerm: 'صلاحية تغيير حالة الوحدات', changeStatus: 'تغيير حالة الوحدات', changeHint: 'غيّر الحالة من هنا فقط، علشان ما يحصلش تغيير بالغلط أثناء العرض على العميل.',
    allowedSt: 'مسموح لك', maxDisc: 'أقصى خصم', customPerm: 'الخطة المخصصة', yes: 'متاحة', no: 'غير متاحة',
    newClient: 'عميل جديد', resetTitle: 'بدء عميل جديد؟', resetMsg: 'هيتم مسح المختارة، الحاسبة، وكل الاختيارات الحالية.', resetOk: 'مسح وبدء من جديد', cancel: 'إلغاء',
    pickPlans: 'خطط السداد المناسبة للعميل', onePlanMin: 'لازم خطة واحدة على الأقل', addPlan: 'إضافة الخطة للمختارة', planUnit: 'وحدة', perFreq: 'القسط',
    feats: ['منطقة ألعاب', 'مصلى', 'جراج 300 عربية', 'نافورة راقصة'], lm: { mosque: 'مسجد الرحمن', school: 'مدرسة التميز', metro: 'محطة المترو', hospital: 'مستشفى السلام', club: 'نادي الشمس' }
  },
  en: {
    home: 'Home', gallery: 'Gallery', location: 'Location', floors: 'Floors', calc: 'Calculator',
    available: 'Available', reserved: 'Reserved', sold: 'Sold',
    floorNames: { G: 'Ground floor', '1': 'First floor' },
    unit: 'Unit', units: 'units', unitsN: n => `${n} units`, areasFrom: (a, b) => `Areas from ${a} to ${b} m²`,
    services: 'Services', restrooms: 'Restrooms', prayer: 'Prayer room', escalators: 'Escalators',
    tapUnit: 'Tap any unit to see its details',
    area: 'Area', dims: 'Dimensions (m)', position: 'Position', front: 'Front', back: 'Back',
    priceAndPlans: 'Price & payment plans', addShort: 'Add to shortlist', inShort: 'In shortlist ✓', sendClient: 'Send to client',
    egp: 'EGP', meter: 'm', m2: 'm²', pricePerM: 'Price per m²', plans: 'Payment plans', cash: 'Cash', years: n => `${n} years`, down: 'Down payment', installment: 'Installment',
    discount: p => `${p}% off`, downPct: p => `${p}% down`, monthly: 'Monthly', quarterly: 'Quarterly', semi: 'Semi-annual',
    shortlist: 'Shortlist', toCompare: n => `${n} units to compare`, email: 'Email', whatsapp: 'WhatsApp', emptyShort: 'No units selected yet.\nTap “Add to shortlist” on any unit.',
    comparison: 'Shortlisted units comparison', plan: 'Payment plan', floor: 'Floor', price: 'Price', activity: 'Activity', matching: n => `${n} matching units`, allUnits: 'All units', all: 'All',
    unitCol: 'Unit', payYears: 'Payment years', actNames: { shop: 'Shop', restaurant: 'Restaurant', office: 'Office', clothes: 'Clothes', homeware: 'Homeware', electronics: 'Electronics', mobiles: 'Mobiles' },
    million: 'M', status: 'Status', setStatus: 'Change status', noPerm: 'No permission to change status',
    nearby: 'Nearby places', by_car: (d, m) => `${d} km · ${m} min by car`, tagline: 'Commercial & admin mall', sent: 'Opened for sending ✓', close: 'Close', sendWa: 'Send on WhatsApp', savePdf: 'Save PDF (soon)',
    stat_floors: 'floors', stat_units: 'retail units', stat_wc: 'restrooms', stat_fountain: 'dancing fountain', roleManager: 'Sales manager',
    fst: { available: 'Available', reserved: 'Reserved', sold: 'Sold' }, unitStatuses: 'Unit status', actsAvail: 'Available activities',
    customPlan: 'Build custom plan', customShort: 'Custom', customTitle: 'Custom plan', backPlans: 'Back to plans', yearsLbl: 'Years', freqLbl: 'Installment frequency', extraLbl: 'Extra payment', extraAmt: 'Payment amount', none: 'None', total: 'Total',
    extraKind: { yearly: 'yearly', semi: 'semi-annual', quarterly: 'quarterly' }, extraN: (n, k, a) => `${n} ${k} × ${Math.round(a).toLocaleString('en-US')}`,
    account: 'My account', roleName: { manager: 'Sales manager' }, statusPerm: 'Unit status permission', changeStatus: 'Change unit status', changeHint: 'Change status here only, so nothing changes by accident while presenting to a client.',
    allowedSt: 'Allowed', maxDisc: 'Max discount', customPerm: 'Custom plan', yes: 'Available', no: 'Not available',
    newClient: 'New client', resetTitle: 'Start a new client?', resetMsg: 'This clears the shortlist, the calculator and all current choices.', resetOk: 'Clear and start over', cancel: 'Cancel',
    pickPlans: 'Payment plans for the client', onePlanMin: 'Keep at least one plan', addPlan: 'Add plan to shortlist', planUnit: 'Unit', perFreq: 'Installment',
    feats: ['Play area', 'Prayer room', '300-car garage', 'Dancing fountain'], lm: { mosque: 'Al-Rahman Mosque', school: 'Excellence School', metro: 'Metro station', hospital: 'Salam Hospital', club: 'Sun Club' }
  }
};
let lang = 'ar'; try { lang = localStorage.getItem('isales.lang') || 'ar'; } catch (e) {}
export const getLang = () => lang;
export function setLang(l) { lang = l; try { localStorage.setItem('isales.lang', l); } catch (e) {} document.documentElement.lang = l; document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr'; }
export const t = () => D[lang];
