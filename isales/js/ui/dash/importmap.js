import { h } from '../dom.js';
import { getLang } from '../../i18n.js';
import { norm } from '../../core/text.js';
import { formDlg, modal } from '../dialog.js';
import { readTable } from '../xlsxRead.js';
import { importRows } from '../../clients.js';

/* Import clients from an Excel / CSV file, column by column: every column of the file gets a target (name, phone, e-mail, source, notes, tags, stage, «add as a note», or ignore),
   the first rows are previewed exactly as they will be saved, duplicates are merged by phone / e-mail on the server, and a report follows (new / merged / skipped + why). */
const L = {
  ar: { title: 'استيراد العملاء من ملف', pick: 'اختر ملف Excel أو CSV', rows: n => `عدد الصفوف: ${n}`, colHead: 'عمود الملف', target: 'يُحفظ في', sample: 'أمثلة',
    t: { '': 'تجاهل العمود', name: 'الاسم', phone: 'الهاتف', email: 'البريد الإلكتروني', source: 'المصدر', notes: 'الملاحظات', tags: 'الأوسمة', status: 'المرحلة', addnote: 'إضافة كملاحظة' },
    stage: 'المرحلة الافتراضية للصفوف التي لا تحدد مرحلة', prev: 'معاينة أول الصفوف كما ستُحفظ', pName: 'الاسم', pPhone: 'الهاتف', pMail: 'البريد', pNotes: 'الملاحظات', pStage: 'المرحلة',
    need: 'حدّد عمودًا للاسم، وعمودًا للهاتف أو البريد الإلكتروني', bad: 'تعذر قراءة الملف أو أنه لا يحتوي صفوفًا', run: 'استيراد', busy: 'جارٍ الاستيراد…', fail: 'تعذر إكمال الاستيراد، حاول مرة أخرى.',
    rTitle: 'نتيجة الاستيراد', rNew: 'عملاء جدد', rMerged: 'مدموجون في عملاء موجودين (رقم أو بريد مكرر)', rSkipped: 'صفوف متخطاة', skipRows: 'الصفوف المتخطاة وسببها', row: n => `صف ${n}`, close: 'إغلاق',
    why: { noName: 'لا يوجد اسم', noContact: 'لا يوجد رقم هاتف أو بريد', badPhone: 'رقم الهاتف غير صحيح', badEmail: 'البريد الإلكتروني غير صحيح' }, more: n => `و${n} صفًا آخر` },
  en: { title: 'Import clients from a file', pick: 'Choose an Excel or CSV file', rows: n => `Rows: ${n}`, colHead: 'File column', target: 'Saved as', sample: 'Examples',
    t: { '': 'Ignore this column', name: 'Name', phone: 'Phone', email: 'E-mail', source: 'Source', notes: 'Notes', tags: 'Tags', status: 'Stage', addnote: 'Add as a note' },
    stage: 'Default stage for rows without a stage', prev: 'Preview of the first rows as they will be saved', pName: 'Name', pPhone: 'Phone', pMail: 'E-mail', pNotes: 'Notes', pStage: 'Stage',
    need: 'Choose a column for the name and a column for the phone or e-mail', bad: 'The file could not be read or has no rows', run: 'Import', busy: 'Importing…', fail: 'The import could not be completed, try again.',
    rTitle: 'Import result', rNew: 'New clients', rMerged: 'Merged into existing clients (same phone or e-mail)', rSkipped: 'Skipped rows', skipRows: 'Skipped rows and why', row: n => `Row ${n}`, close: 'Close',
    why: { noName: 'No name', noContact: 'No phone or e-mail', badPhone: 'Invalid phone number', badEmail: 'Invalid e-mail' }, more: n => `and ${n} more` }
};
const RE = { status: /(مرحله|حاله|status|stage)/, name: /(اسم|name|عميل|client)/, phone: /(هاتف|تليفون|موبايل|جوال|محمول|رقم|phone|mobile|tel|cell)/, email: /(بريد|ايميل|email|mail)/, source: /(مصدر|source)/, notes: /(ملاحظ|note|تعليق|comment)/, tags: /(وسم|وسوم|اوسم|تصنيف|tag|label)/ };
const TARGETS = ['', 'name', 'phone', 'email', 'source', 'notes', 'tags', 'status', 'addnote'];
const fixPh = v => String(v || '').split(/[\/,،;\n]+/).map(x => x.trim()).map(x => /^1\d{9}$/.test(x) ? '0' + x : x).filter(Boolean);

/** ctx = { user, stageKeys, stageName(k), stageKey(value), onDone() } */
export function importDialog(ctx) {
  const T = L[getLang() === 'en' ? 'en' : 'ar'], { stageKeys, stageName, stageKey } = ctx;
  const box = h('div.imp'), maps = []; let rows = [], head = [];
  const stageSel = h('select.dsel', { onchange: () => preview() }, stageKeys.map(k => h('option', { value: k, selected: k === 'interested' }, stageName(k)))), prev = h('div.imp-prev');
  /** One file row -> the client record sent to the server, following the chosen targets. */
  const build = r => {
    const o = { name: '', phones: [], emails: [], source: '', notes: [], tags: [], status: '' };
    maps.forEach((sel, i) => { const v = String(r[i] ?? '').trim(); if (!v) return;
      switch (sel.value) { case 'name': o.name ||= v; break; case 'phone': o.phones.push(...fixPh(v)); break; case 'email': o.emails.push(v); break; case 'source': o.source ||= v; break; case 'notes': o.notes.push(v); break;
        case 'tags': o.tags.push(v); break; case 'status': o.status ||= stageKey(v); break; case 'addnote': o.notes.push(`${head[i] || i + 1}: ${v}`); break; } });
    return { name: o.name, phones: o.phones.join(','), emails: o.emails.join(','), source: o.source, notes: o.notes.join('\n'), tags: o.tags.join(','), status: o.status };
  };
  const has = k => maps.some(s => s.value === k);
  function preview() {
    if (!rows.length) return; const list = rows.slice(0, 5).map(build);
    prev.replaceChildren(h('b', {}, T.prev), h('div.imp-scroll', {}, h('table.dt.impt', {}, h('thead', {}, h('tr', {}, ...[T.pName, T.pPhone, T.pMail, T.pNotes, T.pStage].map(x => h('th', {}, x)))),
      h('tbody', {}, ...list.map(x => h('tr', {}, h('td', {}, x.name || '—'), h('td', { dir: 'ltr' }, x.phones || '—'), h('td', { dir: 'ltr' }, x.emails || '—'), h('td', {}, x.notes || '—'), h('td', {}, stageName(x.status || stageSel.value))))))));
  }
  const mapUi = () => {
    const used = new Set(); maps.length = 0;
    const lines = head.map((name, i) => { const guess = TARGETS.slice(1, 8).find(k => !used.has(k) && RE[k].test(norm(String(name)))) || ''; if (guess && !['phone', 'email', 'notes', 'tags'].includes(guess)) used.add(guess);
      const sel = h('select.dsel', { onchange: preview }, TARGETS.map(k => h('option', { value: k, selected: k === guess }, T.t[k]))); maps[i] = sel;
      const ex = rows.slice(0, 3).map(r => String(r[i] ?? '').trim()).filter(Boolean).join(' · ');
      return h('div.impcol', {}, h('div.imp-h', {}, h('b', {}, name || `#${i + 1}`), h('small.dim', {}, ex || '—')), sel); });
    box.replaceChildren(pick, h('div.sub.dim', {}, T.rows(rows.length)), h('div.imp-cols', {}, ...lines), h('div.prow2', {}, h('span', {}, T.stage), stageSel), prev); preview();
  };
  const pick = h('input', { type: 'file', accept: '.xlsx,.csv,.txt,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel', onchange: async e => { const f = e.target.files[0]; if (!f) return;
    try { const all = await readTable(f); if (all.length < 2) throw new Error('empty'); head = all[0].map(x => String(x ?? '')); rows = all.slice(1); } catch { rows = []; head = []; box.replaceChildren(pick, h('div.lerr', {}, T.bad)); return; } mapUi(); } });
  box.append(pick);
  formDlg(T.title, [{ key: 'x', type: 'info', label: T.pick, value: box }], () => {
    if (!rows.length) return T.bad; if (!has('name') || (!has('phone') && !has('email'))) return T.need;
    const data = rows.map(build), w = h('div.toast', {}, T.busy); document.body.append(w);
    importRows(ctx.user, data, undefined, stageSel.value || 'interested').then(r => { w.remove(); if (r.err) { modal([h('h3', {}, T.title), h('p', {}, T.fail)]); return; } ctx.onDone?.(); report(r); });
  }, { okLabel: T.run, noFocus: true });
  function report(r) {
    const line = (l, n) => h('div.row', {}, h('span', {}, l), h('b', {}, String(n))), sk = r.skips || [];
    modal([h('h3', {}, T.rTitle), line(T.rNew, r.added), line(T.rMerged, r.merged), line(T.rSkipped, r.skipped),
      sk.length ? h('div.imp-skips', {}, h('b', {}, T.skipRows), ...sk.slice(0, 40).map(x => h('div.sub', {}, `${T.row(x.row + 1)} — ${T.why[x.why] || x.why}`)), sk.length > 40 ? h('div.sub.dim', {}, T.more(sk.length - 40)) : null) : null]);
  }
}
