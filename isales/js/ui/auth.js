import { h } from './dom.js';
import { t } from '../i18n.js';
import { login } from '../store.js';
/** Staff sign-in (first run asks once; the session is then kept on the device). */
export function loginScreen(root, onDone) {
  const T = t(), err = h('div.lerr'); err.hidden = true;
  const u = h('input.numin', { type: 'text', autocomplete: 'username', autocapitalize: 'off', placeholder: T.username }), p = h('input.numin', { type: 'password', autocomplete: 'current-password', placeholder: T.password });
  const go = () => { if (login(u.value, p.value)) onDone(); else { err.textContent = T.loginBad; err.hidden = false; } };
  [u, p].forEach(i => i.addEventListener('keydown', e => e.key === 'Enter' && go()));
  root.replaceChildren(h('div.loginwrap', {}, h('div.dlg.login', {}, h('div.lg-logo', { html: '<i>i</i>SALES' }), h('h3', {}, T.loginTitle), u, p, err, h('button.btn.primary', { onclick: go }, T.login))));
}
