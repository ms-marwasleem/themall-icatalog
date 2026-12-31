import { onTabReset } from './dashnav.js';
import { h, s } from '../dom.js';
import { tipHead } from './layout.js';
import { getLang } from '../../i18n.js';
import { fmtDate } from '../../core/date.js';
import { api } from '../../sync.js';
import { pie, PIE_COLORS } from './pie.js';
import { formDlg, confirmDlg, toast } from '../dialog.js';
import { col } from '../palette.js';

// "متابعة المشروع": usage numbers of both tools for the owner (super admin). Data = /api/isales/stats (events table + quotes).
const T = {
  ar: {
    title: 'متابعة المشروع', intro: 'أرقام استخدام الأداتين (iCATALOG وiSALES) منذ بدء التسجيل. تُحسب الزيارة مرة واحدة لكل جلسة، والزائر الفريد بحسب الجهاز.',
    range: { 3650: 'الكل', 7: '7 أيام', 30: '30 يومًا', 90: '90 يومًا', 365: 'سنة' }, load: 'جارٍ التحميل…', fail: 'تعذر تحميل الإحصائيات. يلزم الاتصال بالإنترنت مرة واحدة لتحميل بيانات هذا المستخدم على الجهاز، وبعدها تُفتح دون اتصال.',
    k: { visits: 'الزيارات', uniq: 'زوار فريدون', fresh: 'زوار جدد', installs: 'تثبيتات التطبيق', apps: 'فتح التطبيق المثبّت', logins: 'تسجيلات الدخول', users: 'مستخدمون نشطون', tlogins: 'دخول حسابات التجربة', quotes: 'عروض أسعار أُرسلت', qopen: 'عروض أسعار فُتحت', clients: 'عملاء جدد' },
    c: 'iCATALOG', i: 'iSALES', both: 'الأداتان',
    daily: 'الزيارات اليومية', byTool: 'الزيارات حسب الأداة', src: 'من أين تأتي الزيارات؟', dev: 'الأجهزة', country: 'الدول', city: 'المدن', lang: 'اللغة', other: 'أخرى', empty: 'لا توجد بيانات بعد', total: 'الإجمالي',
    srcN: { direct: 'رابط مباشر', whatsapp: 'واتساب', search: 'محركات البحث', facebook: 'فيسبوك', instagram: 'إنستغرام', twitter: 'تويتر / X', linkedin: 'لينكدإن', tiktok: 'تيك توك', youtube: 'يوتيوب', telegram: 'تيليجرام', snapchat: 'سناب شات', email: 'البريد الإلكتروني', sms: 'رسائل نصية', tool: 'من الأداة الأخرى', internal: 'داخلي', unknown: 'غير معروف', otherPre: 'موقع: ' },
    devN: { mobile: 'هاتف', tablet: 'جهاز لوحي', desktop: 'كمبيوتر' }, langN: { ar: 'العربية', en: 'الإنجليزية' },
    note: 'التثبيتات تُقاس على أندرويد وكروم والكمبيوتر. في آيفون لا يوجد حدث تثبيت، فتظهر مرّات الفتح من الشاشة الرئيسية في «فتح التطبيق المثبّت». الدولة والمدينة تقريبية بحسب عنوان الاتصال. لإظهار مصدر الزيارة من حملة معيّنة أضف إلى الرابط ‎?src=whatsapp أو ‎?src=facebook وما شابه.',
    since: d => `أول تسجيل: ${d}`,
    demo: 'حسابات التجربة', demoIntro: 'هذان الحسابان يُعطيان للعملاء لتجربة الأدوات. تعاد بياناتهما إلى بياناتك أنت (المرجع) في بداية كل ساعة، وتُحذف عروض الأسعار والعملاء الذين أنشأوهم.',
    u: 'اسم المستخدم', role: 'الدور', pw: 'تغيير كلمة المرور', last: 'آخر إعادة ضبط', next: 'الإعادة القادمة', now: 'إعادة الضبط الآن', nowT: 'إعادة ضبط بيانات التجربة؟', nowM: 'ستُعاد بيانات حسابات التجربة إلى بياناتك الحالية فورًا، ويُحذف كل ما غيّروه.', done: 'تمت إعادة الضبط ✓', pwDone: 'تم تغيير كلمة المرور ✓',
    pwTitle: n => `كلمة مرور «${n}»`, newPw: 'كلمة المرور الجديدة', pwShort: 'كلمة المرور 4 خانات على الأقل', roleN: { admin: 'مدير', rep: 'موظف', manager: 'مدير مبيعات' }, demoLink: 'فتح iCATALOG (يعرض بيانات التجربة)', save: 'حفظ',
  },
  en: {
    title: 'Project tracking', intro: 'Usage of both tools (iCATALOG and iSALES) since tracking began. A visit counts once per session; unique visitors are counted per device.',
    range: { 3650: 'All', 7: '7 days', 30: '30 days', 90: '90 days', 365: '1 year' }, load: 'Loading…', fail: 'Could not load the statistics. An internet connection is needed once to download this user’s data on this device; after that it opens offline.',
    k: { visits: 'Visits', uniq: 'Unique visitors', fresh: 'New visitors', installs: 'App installs', apps: 'Installed-app launches', logins: 'Sign-ins', users: 'Active users', tlogins: 'Test-account sign-ins', quotes: 'Quotes sent', qopen: 'Quotes opened', clients: 'New clients' },
    c: 'iCATALOG', i: 'iSALES', both: 'Both tools',
    daily: 'Daily visits', byTool: 'Visits by tool', src: 'Where do visits come from?', dev: 'Devices', country: 'Countries', city: 'Cities', lang: 'Language', other: 'Other', empty: 'No data yet', total: 'Total',
    srcN: { direct: 'Direct link', whatsapp: 'WhatsApp', search: 'Search engines', facebook: 'Facebook', instagram: 'Instagram', twitter: 'Twitter / X', linkedin: 'LinkedIn', tiktok: 'TikTok', youtube: 'YouTube', telegram: 'Telegram', snapchat: 'Snapchat', email: 'Email', sms: 'SMS', tool: 'From the other tool', internal: 'Internal', unknown: 'Unknown', otherPre: 'Site: ' },
    devN: { mobile: 'Phone', tablet: 'Tablet', desktop: 'Desktop' }, langN: { ar: 'Arabic', en: 'English' },
    note: 'Installs are measured on Android, Chrome and desktop. iPhone has no install event, so launches from the home screen show under “Installed-app launches”. Country and city are approximate (from the connection). To label a campaign add ?src=whatsapp or ?src=facebook to the link.',
    since: d => `Tracking since ${d}`,
    demo: 'Test accounts', demoIntro: 'These two accounts are given to clients to try the tools. At the top of every hour their data is reset to YOUR data (the reference) and the quotes and clients they created are deleted.',
    u: 'Username', role: 'Role', pw: 'Change password', last: 'Last reset', next: 'Next reset', now: 'Reset now', nowT: 'Reset the test data?', nowM: 'The test accounts’ data is restored to your current data right now; everything they changed is lost.', done: 'Reset done ✓', pwDone: 'Password changed ✓',
    pwTitle: n => `Password for “${n}”`, newPw: 'New password', pwShort: 'At least 4 characters', roleN: { admin: 'Admin', rep: 'Employee', manager: 'Sales manager' }, demoLink: 'Open iCATALOG (shows the test data)', save: 'Save',
  }
};
const D = () => T[getLang() === 'en' ? 'en' : 'ar'];
const nf = n => (+n || 0).toLocaleString('en-US');
const COL = { c: PIE_COLORS[0], i: PIE_COLORS[2] };
const dayShort = k => { const [y, m, d] = k.split('-').map(Number); return fmtDate(new Date(y, m - 1, d)).replace(/\s\d{4}$/, ''); };
let range = 3650, cache = null;
onTabReset(() => { range = 3650; });

/** Line chart of daily visits, one line per tool (plain SVG, values readable through the table-like legend and tooltips). */
function lineChart(rows, S) {
  const days = []; const to = new Date(); for (let i = range - 1; i >= 0 && days.length < 120; i--) { const d = new Date(to - i * 864e5); days.push(d.toISOString().slice(0, 10)); }
  const use = range > 120 ? [...new Set(rows.map(r => r.d))].sort() : days;
  const val = (t, d) => rows.filter(r => r.tool === t && r.d === d).reduce((a, r) => a + r.n, 0);
  const sets = [['c', S.c], ['s', S.i]].map(([t, l]) => ({ t, l, v: use.map(d => val(t, d)) }));
  const max = Math.max(1, ...sets.flatMap(x => x.v)), W = 600, H = 170, P = { l: 30, r: 8, t: 10, b: 22 }, X = i => P.l + (use.length < 2 ? 0 : i / (use.length - 1)) * (W - P.l - P.r), Y = v => H - P.b - v / max * (H - P.t - P.b);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'ln-svg', role: 'img' });
  for (let g = 0; g <= 3; g++) { const v = Math.round(max * g / 3), y = Y(v); svg.append(s('line', { x1: P.l, x2: W - P.r, y1: y, y2: y, stroke: col('--white-a08') }), s('text', { x: P.l - 4, y: y + 3, 'text-anchor': 'end', class: 'ln-t' }, String(v))); }
  [0, Math.floor((use.length - 1) / 2), use.length - 1].forEach(i => use[i] && svg.append(s('text', { x: X(i), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === use.length - 1 ? 'end' : 'middle', class: 'ln-t' }, dayShort(use[i]))));
  sets.forEach(x => { const col = COL[x.t === 'c' ? 'c' : 'i'];
    svg.append(s('polyline', { points: x.v.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' '), fill: 'none', stroke: col, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    x.v.forEach((v, i) => v > 0 && use.length <= 45 && svg.append(s('circle', { cx: X(i), cy: Y(v), r: 2.6, fill: col }, s('title', {}, `${x.l} · ${dayShort(use[i])}: ${v}`)))); });
  return h('div.ln', {}, svg, h('div.ln-lg', {}, sets.map(x => h('span', {}, h('i', { style: { background: COL[x.t === 'c' ? 'c' : 'i'] } }), x.l, ' ', h('b.num', {}, nf(x.v.reduce((a, b) => a + b, 0)))))));
}

export function statsPage({ user }) {
  const S = D(), root = h('div.cpage', {}, h('div.sub.dim', {}, S.load));
  const srcLabel = k => { if (!k) return S.srcN.unknown; if (k.startsWith('other:')) return S.srcN.otherPre + k.slice(6); return S.srcN[k] || k; };
  const draw = r => {
    const sum = (rows, f) => rows.filter(f).reduce((a, x) => a + x.n, 0), cnt = (kind, tool) => sum(r.tot, x => x.kind === kind && (!tool || x.tool === tool));
    const uniq = r.tot.filter(x => x.kind === 'visit').reduce((a, x) => a + x.u, 0), lg = w => r.logins.find(x => x.ws === w) || { n: 0, u: 0 };
    const kpi = (l, v, sub) => h('div.kpi', {}, h('div.kl', {}, l), h('div.kv', {}, h('bdi', {}, nf(v))), sub ? h('div.ks', {}, sub) : null);
    const two = (kind) => `${S.c} ${nf(cnt(kind, 'c'))} · ${S.i} ${nf(cnt(kind, 's'))}`;
    const chips = h('div.chips', {}, [3650, 7, 30, 90, 365].map(d => h('button.pill.sm' + (range === d ? '.on' : ''), { onclick: () => { range = d; load(); } }, S.range[d])));
    const kpis = h('div.kpis', {}, kpi(S.k.visits, cnt('visit'), two('visit')), kpi(S.k.uniq, uniq), kpi(S.k.fresh, r.newVisitors), kpi(S.k.installs, cnt('install'), two('install')), kpi(S.k.apps, cnt('app'), two('app')),
      kpi(S.k.logins, lg('r').n), kpi(S.k.users, lg('r').u), kpi(S.k.tlogins, lg('t').n), kpi(S.k.quotes, r.quotes.sent), kpi(S.k.qopen, r.quotes.opened), kpi(S.k.clients, r.clients));
    const po = { other: S.other, empty: S.empty };
    const srcM = new Map(); for (const x of r.src) srcM.set(x.src || 'direct', (srcM.get(x.src || 'direct') || 0) + x.n);
    const ctry = new Map(), city = []; for (const g of r.geo) { const c = g.country || '??'; ctry.set(c, (ctry.get(c) || 0) + g.n); if (g.city) city.push([`${g.city}${g.country ? ' · ' + countryName(g.country) : ''}`, g.n]); }
    const cityRows = city.slice(0, 20);
    const pies = h('div.sgrid', {},
      h('div.card2', {}, h('h4', {}, S.src), pie([...srcM].map(([k, n]) => [srcLabel(k), n]), { ...po, max: 8 })),
      h('div.card2', {}, h('h4', {}, S.byTool), pie([[S.c, sum(r.tot, x => x.kind === 'visit' && x.tool === 'c')], [S.i, sum(r.tot, x => x.kind === 'visit' && x.tool === 's')]], po)),
      h('div.card2', {}, h('h4', {}, S.dev), pie(r.dev.map(x => [S.devN[x.dev] || x.dev || '—', x.n]), po)),
      h('div.card2', {}, h('h4', {}, S.country), pie([...ctry].map(([c, n]) => [countryName(c), n]), po)),
      h('div.card2', {}, h('h4', {}, S.city), pie(cityRows, { ...po, max: 8 })),
      h('div.card2', {}, h('h4', {}, S.lang), pie(r.lang.map(x => [S.langN[x.lang] || x.lang || '—', x.n]), po)));
    root.replaceChildren(chips, kpis, h('div.card2', {}, tipHead('h4', S.daily, [S.intro, S.note]), r.daily.length ? lineChart(r.daily, S) : h('div.sub.dim', {}, S.empty)), pies,
      r.since ? h('div.sub.dim', {}, S.since(fmtDate(r.since))) : null, testCard());
  };
  const load = async () => { const r = await api('/stats?days=' + range, undefined, 'GET'); if (r.tot) { cache = r; draw(r); } else if (!cache) root.replaceChildren(h('div.sub.dim', {}, S.fail)); };
  const testBox = h('div.card2'), testCard = () => testBox;
  const loadTest = async () => {
    const r = await api('/test', undefined, 'GET'); if (!r.users) return;
    const when = at => at ? fmtDate(at, true) : '—';
    testBox.replaceChildren(tipHead('h4', S.demo, S.demoIntro),
      ...r.users.map(u => h('div.rec', {}, h('b', {}, u.username), h('span', {}, `${u.name} · ${S.roleN[u.role] || u.role}`),
        h('button.pill.sm', { onclick: () => formDlg(S.pwTitle(u.username), [{ key: 'pw', label: S.newPw, type: 'text', value: '' }], v => { if (String(v.pw || '').length < 4) return S.pwShort; api('/test/pw', { uid: u.id, password: v.pw }).then(x => toast(x.ok ? S.pwDone : S.pwShort, !x.ok)); }, { okLabel: S.save }) }, S.pw))),
      h('div.sub', {}, `${S.last}: ${when(r.lastReset)} · ${S.next}: ${when(r.next)}`),
      h('div.chips', {}, h('button.pill', { onclick: () => confirmDlg(S.nowT, S.nowM, async () => { const x = await api('/test/reset', {}); toast(x.ok ? S.done : S.fail, !x.ok); loadTest(); }) }, S.now),
        h('a.pill', { href: `https://${location.host.replace(/^isales\./, 'icatalog.')}/`, target: '_blank', rel: 'noopener' }, S.demoLink)));
  };
  load(); loadTest();
  if (cache) draw(cache);
  return root;
}
const regionNames = (() => { try { return { ar: new Intl.DisplayNames(['ar'], { type: 'region' }), en: new Intl.DisplayNames(['en'], { type: 'region' }) }; } catch (e) { return null; } })();
function countryName(c) { if (!c || c === '??') return '—'; try { return regionNames?.[getLang() === 'en' ? 'en' : 'ar'].of(c) || c; } catch (e) { return c; } }
export const statsTabName = () => D().title;
