import { db } from '../../data/db.js';
import { waList } from '../../core/templates.js';
import { whatsappUrl } from '../phone.js';
import { X } from './strings.js';
import { floatMenu } from './actionmenu.js';

/** The ONE message-template picker for a client: the follow-up templates (own copy of the employee, else the company defaults) with the placeholders filled from the client, the employee, the project and the unit.
 *  Used by the «رسالة جاهزة» action (dialog with a preview) and by the WhatsApp / e-mail icons next to a number or an address (small list). */
export const fillTpl = (txt, c, user) => (txt || '').replace(/\{name\}/g, c.name || '').replace(/\{employee\}/g, user.name || '').replace(/\{project\}/g, db.project.name || '').replace(/\{unit\}/g, c.unit || (c.sent_codes || [])[0] || '');
export const followTemplates = user => waList(db.users.find(x => x.id === user.id) || user);
/** msgMenu(anchor, { user, client, channel: 'wa' | 'mail', value, onUse(templateName) }): a small list of the templates + «بدون قالب» (an empty chat / e-mail). */
export const msgMenu = (anchor, { user, client, channel, value, onUse }) => {
  const R = X().cr, open = (text, name) => {
    if (channel === 'mail') location.href = `mailto:${encodeURIComponent(value)}?subject=${encodeURIComponent(db.project.name || '')}&body=${encodeURIComponent(text)}`;
    else window.open(whatsappUrl(value, text), '_blank', 'noopener');
    onUse?.(name);
  };
  floatMenu(anchor, [...followTemplates(user).map(x => ({ label: x.name, onclick: () => open(fillTpl(x.text, client, user), x.name) })), { label: R.waNone, onclick: () => open('', '') }]);
};
