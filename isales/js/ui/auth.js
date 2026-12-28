import { h, pwWrap } from './dom.js';
import { installButton } from './install.js';
import { t } from '../i18n.js';
import { login, logout } from '../store.js';
import { flush } from '../sync.js';
import { requestPasswordReset, completePasswordReset, changePassword } from '../data/db.js';
import { formDlg, toast } from './dialog.js';
import { dt, errMsg } from './dash/dt.js';

/** Staff sign-in (first run asks once; the session is then kept on the device). Forgot password = code to the registered email. */
export function loginScreen(root, onDone) {
  const T = t(), F = dt().pf, err = h('div.lerr'); err.hidden = true;
  const u = h('input.numin', { type: 'text', autocomplete: 'username', autocapitalize: 'off', placeholder: F.idPh, dir: 'ltr' }), p = h('input.numin', { type: 'password', autocomplete: 'current-password', placeholder: T.password });
  const must = (user, oldPw, id) => formDlg(F.mustTitle, [{ type: 'info', value: F.mustMsg, noFocus: true }, { key: 'n', label: F.newPw, type: 'password' }, { key: 'n2', label: F.newPw2, type: 'password' }],
    v => { if (v.n !== v.n2) return dt().errors.mismatch; const r = changePassword(user.id, oldPw, v.n); if (r.err) return errMsg(r.err); toast(F.pwDone); flush().then(() => login(id, v.n)).then(x => x.err ? location.reload() : onDone()); }, { okLabel: F.changePw });
  const go = async () => { const r = await login(u.value, p.value);
    if (r.err) { err.textContent = errMsg(r.err); err.hidden = false; return; }
    if (r.mustChange) { const pw = p.value, id = u.value; logout(true); must(r.user, pw, id); return; }
    onDone(); };
  const forgot = () => formDlg(F.forgotTitle, [{ key: 'e', label: dt().emp.email, dir: 'ltr' }], v => {
    const r = requestPasswordReset(v.e); toast(F.sent);
    if (r.demoCode) setTimeout(() => formDlg(F.resetTitle, [{ type: 'info', value: F.sent + '\n' + F.demoCode(r.demoCode), noFocus: true }, { key: 'c', label: F.code, dir: 'ltr' }, { key: 'n', label: F.newPw, type: 'password' }, { key: 'n2', label: F.newPw2, type: 'password' }],
      x => { if (x.n !== x.n2) return dt().errors.mismatch; const k = completePasswordReset(v.e, x.c, x.n); if (k.err) return errMsg(k.err); toast(F.done); }, { okLabel: F.resetTitle }), 60);
  }, { okLabel: F.send, note: F.forgotMsg });
  [u, p].forEach(i => i.addEventListener('keydown', e => e.key === 'Enter' && go()));
  root.replaceChildren(h('div.loginwrap', {}, h('div.lcol', {}, h('div.dlg.login', {}, h('div.lg-logo', { html: '<i>i</i>SALES' }), h('h3', {}, T.loginTitle), u, pwWrap(p), err, h('button.btn.primary', { onclick: go }, T.login), h('div.sub.dim', { style: 'font-size:11px;line-height:1.6;margin-top:10px;text-align:center' }, F.onlineNote), h('button.linkbtn', { onclick: forgot }, F.forgot)), h('div.inst-row.inst-outer', {}, installButton('btn', true)))));
}
