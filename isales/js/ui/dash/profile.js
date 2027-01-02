import { h } from '../dom.js';
import { tipHead } from './layout.js';
import { updateProfile, isAdmin, requestEmailChange, confirmEmailChange, changePassword, requestPasswordReset, completePasswordReset } from '../../data/db.js';
import { dt, errMsg } from './dt.js';
import { formDlg, notice, toast } from '../dialog.js';
import { templatesCard } from './templates.js';
import { notifyCard } from './notifycard.js';
import { myPermsCard } from './myperms.js';

/** Own account: username/name, email (confirmed on the CURRENT email), password (confirmed with the old one). Same page for admin and employees. */
export function profile({ user, redraw }) {
  const D = dt(), F = D.pf;
  const nameSave = () => formDlg(F.name, [{ key: 'name', label: F.name, value: user.name }],
    v => { const r = updateProfile(user, { name: v.name }); if (r.err) return errMsg(r.err); toast(D.saved); window.dispatchEvent(new Event('isales:profile')); redraw(); }, { okLabel: D.save });
  const infoSave = () => formDlg(F.username, [{ key: 'username', label: F.username, value: user.username, dir: 'ltr' }],
    v => { const r = updateProfile(user, { username: v.username }); if (r.err) return errMsg(r.err); toast(D.saved); redraw(); }, { okLabel: D.save });
  const emailFlow = () => formDlg(user.email ? F.changeEmail : F.addEmail, [{ key: 'e', label: F.newEmail, dir: 'ltr' }], v => {
    const r = requestEmailChange(user, v.e); if (r.err) return errMsg(r.err); if (r.done) { toast(F.emailDone); redraw(); return; }
    setTimeout(() => formDlg(F.changeEmail, [{ type: 'info', value: F.sentTo(r.sentTo) + '\n' + F.demoCode(r.demoCode), noFocus: false }, { key: 'code', label: F.code, dir: 'ltr' }],
      c => { const x = confirmEmailChange(user, c.code); if (x.err) return errMsg(x.err); toast(F.emailDone); redraw(); }, { okLabel: F.confirm }), 60);
  }, { okLabel: D.ok });
  /** "I forgot my current password": a code goes to the registered email, then a new password is set, right here (no trip to the sign-in screen). */
  const forgotFlow = () => { if (!user.email) return notice(F.forgotOld, F.forgotNoEmail); const r = requestPasswordReset(user.email); toast(F.forgotSent(user.email));
    setTimeout(() => formDlg(F.resetTitle, [{ type: 'info', value: F.forgotSent(user.email) + '\n' + F.demoCode(r.demoCode), noFocus: true }, { key: 'c', label: F.code, dir: 'ltr' }, { key: 'n', label: F.newPw, type: 'password' }, { key: 'n2', label: F.newPw2, type: 'password' }],
      x => { if (x.n !== x.n2) return D.errors.mismatch; const k = completePasswordReset(user.email, x.c, x.n); if (k.err) return errMsg(k.err); toast(F.forgotDone); }, { okLabel: F.changePw }), 60); };
  const pwFlow = () => formDlg(F.changePw, [{ key: 'o', label: F.oldPw, type: 'password' }, { key: 'n', label: F.newPw, type: 'password' }, { key: 'n2', label: F.newPw2, type: 'password' }, { type: 'link', label: F.forgotOld, onclick: forgotFlow }],
    v => { if (v.n !== v.n2) return D.errors.mismatch; const r = changePassword(user.id, v.o, v.n); if (r.err) return errMsg(r.err); toast(F.pwDone); }, { okLabel: F.changePw });
  const row = (l, v, btn) => h('div.prow2', {}, h('span.sub', {}, l), h('b', {}, v), btn);
  return h('div.cpage', {}, h('div.card2', {}, tipHead('h4', F.title, F.emailWhy),
    row(F.name, user.name, isAdmin(user) ? h('button.pill.sm', { onclick: nameSave }, D.edit) : null), row(F.username, user.username, h('button.pill.sm', { onclick: infoSave }, D.edit)),
    row(F.email, user.email || F.emailNone, h('button.pill.sm', { onclick: emailFlow }, user.email ? F.changeEmail : F.addEmail))),
    h('div.card2', {}, h('h4', {}, F.pw), h('button.pill', { onclick: pwFlow }, F.changePw)), notifyCard(), myPermsCard({ user }), templatesCard({ user, scope: 'mine', redraw }));
}
