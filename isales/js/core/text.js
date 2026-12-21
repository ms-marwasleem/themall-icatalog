/** Arabic digits (٠-٩ and ۰-۹) -> 0-9, so numbers typed with an Arabic keyboard are accepted everywhere. */
export const latinDigits = s => String(s ?? '').replace(/[٠-٩]/g, c => c.charCodeAt(0) - 1632).replace(/[۰-۹]/g, c => c.charCodeAt(0) - 1776).replace(/[٫]/g, '.').replace(/[،]/g, ',');
/** Search form of a text: letter variants are treated as the same letter (أ إ آ ا، ى ي، ة ه، ؤ و، ئ ي), diacritics and tatweel are ignored, digits are Latin, case is ignored. */
export const norm = s => latinDigits(s).replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').toLowerCase().trim();
