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
    feats: ['Play area', 'Prayer room', '300-car garage', 'Dancing fountain'], lm: { mosque: 'Al-Rahman Mosque', school: 'Excellence School', metro: 'Metro station', hospital: 'Salam Hospital', club: 'Sun Club' }
  }
};
let lang = 'ar'; try { lang = localStorage.getItem('isales.lang') || 'ar'; } catch (e) {}
export const getLang = () => lang;
export function setLang(l) { lang = l; try { localStorage.setItem('isales.lang', l); } catch (e) {} document.documentElement.lang = l; document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr'; }
export const t = () => D[lang];
