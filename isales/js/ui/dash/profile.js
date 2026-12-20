import { h } from '../dom.js';
import { updateProfile, requestEmailChange, confirmEmailChange, changePassword } from '../../data/db.js';
import { dt, errMsg } from './dt.js';
import { formDlg, toast } from '../dialog.js';

/** Own account: username/name, email (confirmed on the CURRENT email), password (confirmed with the old one). Same page for admin and employees. */
export function profile({ user, redraw }) {
  const D = dt(), F = D.pf;
  const infoSave = () => formDlg(F.saveInfo, [{ key: 'name', label: F.name, value: user.name }, { key: 'username', label: F.username, value: user.username, dir: 'ltr' }],
    v => { const r = updateProfile(user, v); if (r.err) return errMsg(r.err); toast(D.saved); redraw(); }, { okLabel: D.save });
  const emailFlow = () => formDlg(user.email ? F.changeEmail : F.addEmail, [{ key: 'e', label: F.newEmail, dir: 'ltr' }], v => {
    const r = requestEmailChange(user, v.e); if (r.err) return errMsg(r.err); if (r.done) { toast(F.emailDone); redraw(); return; }
    setTimeout(() => formDlg(F.changeEmail, [{ type: 'info', value: F.sentTo(r.sentTo) + '\n' + F.demoCode(r.demoCode), noFocus: false }, { key: 'code', label: F.code, dir: 'ltr' }],
      c => { const x = confirmEmailChange(user, c.code); if (x.err) return errMsg(x.err); toast(F.emailDone); redraw(); }, { okLabel: F.confirm }), 60);
  }, { okLabel: D.ok });
  const pwFlow = () => formDlg(F.changePw, [{ key: 'o', label: F.oldPw, type: 'password' }, { key: 'n', label: F.newPw, type: 'password' }, { key: 'n2', label: F.newPw2, type: 'password' }, { type: 'info', value: F.forgotOld }],
    v => { if (v.n !== v.n2) return D.errors.mismatch; const r = changePassword(user.id, v.o, v.n); if (r.err) return errMsg(r.err); toast(F.pwDone); }, { okLabel: F.changePw });
  const row = (l, v, btn) => h('div.prow2', {}, h('span.sub', {}, l), h('b', {}, v), btn);
  return h('div.cpage', {}, h('div.card2', {}, h('h4', {}, F.title),
    row(F.name, user.name), row(F.username, user.username, h('button.pill.sm', { onclick: infoSave }, D.edit)),
    row(F.email, user.email || F.emailNone, h('button.pill.sm', { onclick: emailFlow }, user.email ? F.changeEmail : F.addEmail)), h('div.sub.dim', {}, F.emailWhy)),
    h('div.card2', {}, h('h4', {}, F.pw), h('button.pill', { onclick: pwFlow }, F.changePw)));
}
