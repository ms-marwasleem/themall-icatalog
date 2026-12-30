import { db } from '../data/db.js';

/** Message templates. Defaults are edited by the admin (project.waTemplates, project.quoteTpl); every employee can keep his own copy in his account (user.tpl); sending uses his own if he edited it, else the default. */
export const DEFAULT_QUOTE = {
  ar: 'أهلًا بك {name} 👋\nمقارنة الوحدات المتاحة لمشروع {project}\n{count} + خطط السداد المناسبة:\n{link}\nيمكنك تنزيل الملف PDF من داخل الصفحة.\n{employee} — فريق المبيعات',
  en: 'Hello {name} 👋\nComparison of available units for {project}\n{count} + suitable payment plans:\n{link}\nYou can download the PDF from inside the page.\n{employee} — Sales team'
};
export const waList = u => (u?.tpl?.follow?.length ? u.tpl.follow : db.project.waTemplates) || [];
/** The custom text for the quote message (kind 'wa' or 'mail'), or '' when nobody changed the original wording. */
export const quoteTpl = (u, kind, lang) => u?.tpl?.[kind]?.[lang] || db.project.quoteTpl?.[kind]?.[lang] || '';
export const fillQuote = (text, v) => text.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)).replace(/ +\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();

