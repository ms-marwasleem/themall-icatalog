import { h } from '../dom.js';
import { isAdmin } from '../../data/db.js';
import { dt } from './dt.js';
import { N } from './strings2.js';
import { templatesCard } from './templates.js';

/** General settings (general manager): the default message templates used by every employee who has not edited his own. */
export function settingsPage({ user, redraw }) {
  if (!isAdmin(user)) return h('div.empty', {}, dt().errors.denied);
  return h('div.cpage', {}, templatesCard({ user, scope: 'default', redraw }));
}
