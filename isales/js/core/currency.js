/** The one place that knows the currencies: a short Arabic word without the country («جنيه» not «جنيه مصري», «ريال» not «ريال سعودي»). */
export const CURRENCIES = [
  { en: 'EGP', ar: 'جنيه', name: 'Egyptian pound' }, { en: 'USD', ar: 'دولار', name: 'US dollar' }, { en: 'EUR', ar: 'يورو', name: 'Euro' },
  { en: 'SAR', ar: 'ريال', name: 'Saudi riyal' }, { en: 'AED', ar: 'درهم', name: 'UAE dirham' }, { en: 'KWD', ar: 'دينار', name: 'Kuwaiti dinar' },
  { en: 'QAR', ar: 'ريال', name: 'Qatari riyal' }, { en: 'BHD', ar: 'دينار', name: 'Bahraini dinar' }, { en: 'OMR', ar: 'ريال', name: 'Omani rial' }];
/** What is shown next to a price for a stored currency {ar, en}: the short word in Arabic, the code in English. */
export const currencyWord = (c, lang) => { const code = (c && c.en) || 'EGP'; return lang === 'en' ? code : (CURRENCIES.find(x => x.en === code)?.ar || (c && c.ar) || 'جنيه'); };
