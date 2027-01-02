// iSALES data layer: the ONE place that owns users, units, plans, project settings, audit log, approvals and conflicts.
// Today it persists to localStorage (and syncs between tabs); every function here maps 1:1 to a future Cloudflare API endpoint,
// so swapping to the server only means re-implementing this file. UI code must never mutate data except through these functions.
import { units as seedUnits } from './themall.units.js';
import { project as seedProject, users as seedUsers } from './themall.project.js';
import { payCount, PAY_FREQS } from '../core/plan.js';
import { jobsState, effPerms, rankOf, outranks, jobPerms, grantsAbove, levelRole, GM_ID, TITLE_LEVELS, PERM_KEYS } from '../core/permissions.js';

const KEY = 'isales.db.v2';
const subs = new Set();
const clone = o => JSON.parse(JSON.stringify(o));
const now = () => Date.now();
const uid = p => p + Math.random().toString(36).slice(2, 9);
const num = () => String(Math.floor(100000 + Math.random() * 900000));

/** Live documents. Identity of these objects never changes (reload merges in place) so the UI can hold references. */
export const db = { rev: 0, ws: 'r', units: {}, project: {}, users: [], titles: [], audit: [], discounts: [], conflicts: [], resets: {}, pendingEmail: {} };

const HL_NAMES = { floors: { ar: 'أدوار', en: 'Floors' }, units: { ar: 'وحدة تجارية', en: 'Retail units' }, wc: { ar: 'دورة مياه', en: 'Restrooms' }, escalators: { ar: 'سلالم كهربائية', en: 'Escalators' }, games: { ar: 'منطقة ألعاب', en: 'Play area' }, prayer: { ar: 'مصلى', en: 'Prayer room' }, garage: { ar: 'جراج سيارات', en: 'Car garage' }, fountain: { ar: 'نافورة راقصة', en: 'Dancing fountain' } };
const LM_NAMES = { mosque: { ar: 'مسجد الرحمن', en: 'Al-Rahman Mosque' }, school: { ar: 'مدرسة التميز', en: 'Excellence School' }, metro: { ar: 'محطة المترو', en: 'Metro station' }, hospital: { ar: 'مستشفى السلام', en: 'Salam Hospital' }, club: { ar: 'نادي الشمس', en: 'Sun Club' } };
/** Bring any stored/seed document to the current shape (older builds: price per unit, front/back flag, % only payments). */
function migrate(doc) {
  doc.titles ||= [];
  const P = doc.project, us = Object.values(doc.units);
  if (!P.locations) P.locations = [{ id: 'front', ar: 'أمامي', en: 'Front' }, { id: 'back', ar: 'خلفي', en: 'Back' }];
  if (!P.plan) P.plan = { frontSide: 'bottom', northDeg: 0 };
  { const DEF = { G: { ar: 'الدور الأرضي', en: 'Ground floor' }, '1': { ar: 'الدور الأول', en: 'First floor' } };
    for (const f of P.floors || []) { if (!f.name) f.name = DEF[f.code] || { ar: 'الدور ' + f.code, en: 'Floor ' + f.code }; for (const k of ['restrooms', 'prayer', 'escalators']) if (!(f[k] >= 0)) f[k] = 0; } }
  if (!Array.isArray(P.phases)) P.phases = [];
  for (const u of us) if (typeof u.phase !== 'string') u.phase = '';
  if (!P.clientRequired || typeof P.clientRequired !== 'object') P.clientRequired = {};
  /* follow-up WhatsApp templates (admin edits them); placeholders: {name} client, {employee} sender, {project}, {unit} */
  if (!Array.isArray(P.waTemplates)) P.waTemplates = [
    { id: 'w1', name: 'متابعة بعد إرسال العرض', text: 'السلام عليكم {name}، معك {employee} من {project}. أرسلتُ إليك عرض السعر وأحببتُ الاطمئنان على وصوله، وأن أجيب عن أي استفسار لديك.' },
    { id: 'w2', name: 'دعوة لمعاينة الوحدة', text: 'السلام عليكم {name}، معك {employee} من {project}. يسعدنا استضافتك لمعاينة الوحدة {unit} على الطبيعة. ما الموعد المناسب لك هذا الأسبوع؟' },
    { id: 'w3', name: 'تذكير بموعد', text: 'السلام عليكم {name}، أذكّرك بموعدنا المتفق عليه في {project}. أرجو تأكيد حضورك، ومعك {employee} لأي استفسار.' },
    { id: 'w4', name: 'شكر بعد الزيارة', text: 'شكرًا لزيارتك {project} يا {name}. يسعدني الرد على أي استفسار بعد المعاينة، وأنا بانتظار قرارك.' },
    { id: 'w5', name: 'تذكير بعرض الحجز', text: 'السلام عليكم {name}، معك {employee} من {project}. أود تذكيرك بأن الوحدة {unit} ما زالت متاحة حاليًا، وأرجو إفادتي برغبتك في الحجز.' }];
  if (!Array.isArray(P.clientSources)) P.clientSources = [{ id: 'ad', ar: 'إعلان شارع', en: 'Street advert' }, { id: 'ref', ar: 'ترشيح من صديق', en: 'Friend referral' }, { id: 'visit', ar: 'جالنا المكتب', en: 'Walked into the office' }, { id: 'social', ar: 'سوشيال ميديا', en: 'Social media' }, { id: 'past', ar: 'هو عميل سابق', en: 'Previous client' }, { id: 'other', ar: 'أخرى', en: 'Other' }];
  /* v2: add «سوشيال ميديا» / «عميل سابق» / «ترشيح» to saved lists once (admin edits afterwards are respected) */
  if (P.clientSourcesV !== 2) { P.clientSourcesV = 2; const L = P.clientSources, has = id => L.some(x => x.id === id), o = L.findIndex(x => x.id === 'other'), put = x => { if (!has(x.id)) L.splice(o >= 0 ? L.findIndex(y => y.id === 'other') : L.length, 0, x); };
    const so = L.find(x => x.id === 'social'); if (so && so.ar === 'مواقع التواصل') so.ar = 'سوشيال ميديا'; else if (!so && !L.some(x => x.ar === 'سوشيال ميديا')) put({ id: 'social', ar: 'سوشيال ميديا', en: 'Social media' });
    put({ id: 'past', ar: 'عميل سابق', en: 'Previous client' }); if (!L.some(x => x.id === 'ref' || x.ar === 'ترشيح')) put({ id: 'ref', ar: 'ترشيح', en: 'Referral' }); }
  /* v3: clearer names of the «عرفنا من» options (only the ones still carrying the old wording; the admin's own edits are kept) */
  if (P.clientSourcesV !== 3) { P.clientSourcesV = 3; const NEW = { ad: ['إعلان', 'إعلان شارع', 'Advert', 'Street advert'], ref: ['ترشيح', 'ترشيح من صديق', 'Referral', 'Friend referral'], visit: ['زيارة', 'جالنا المكتب', 'Walk-in', 'Walked into the office'], past: ['عميل سابق', 'هو عميل سابق', 'Previous client', 'Previous client'] };
    for (const x of P.clientSources) { const n = NEW[x.id]; if (!n) continue; if (x.ar === n[0]) x.ar = n[1]; if (x.en === n[2]) x.en = n[3]; } }
  { const st = P.plan.streets, E = { ar: '', en: '' }; P.plan.streets = (st && 'front' in st) ? { front: { ...E, ...st.front }, right: { ...E, ...st.right }, left: { ...E, ...st.left }, back: { ...E, ...st.back } } : { front: { ...E }, right: { ...E }, left: { ...E }, back: { ...E } }; }
  /* demo logins changed: upgrade saved copies that still carry the old defaults (never touches credentials someone changed) */
  for (const u of doc.users || []) { if (u.id === 'u0' && u.username === 'admin' && u.password === 'admin123') u.password = 'admin'; if (u.id === 'u1' && u.username === 'ahmed' && u.password === '1234') { u.username = 'test'; u.password = 'test'; } }
  P.frequencies = { monthly: 12, quarterly: 4, semi: 2, yearly: 1, ...(P.frequencies || {}) };
  for (const x of P.highlights || []) { if (x.icon === 'drop') x.icon = 'fountain'; if (x.icon === 'gamepad') x.icon = 'play'; }
  for (const x of P.highlights || []) if (!x.name) x.name = HL_NAMES[x.id] || { ar: x.id, en: x.id };
  for (const l of P.landmarks || []) { if (!l.name) l.name = LM_NAMES[l.id] || { ar: l.id, en: l.id }; if (!l.x && l.x !== 0) { l.x = 50; l.y = 50; } }
  if (P.photos?.length && typeof P.photos[0] === 'string') { const home = new Set(P.cover || []); P.photos = P.photos.map(n => ({ id: 'ph_' + n, src: `assets/photos/${n}.webp`, home: home.has(n) })); }
  delete P.cover; if (P.photos?.length && !P.photos.some(x => x.home)) P.photos[0].home = true;
  if (!P.maintenance) P.maintenance = P.customPlan?.maintenance ? { ...P.customPlan.maintenance } : { on: false, type: 'pct', pct: 5, amt: 0, due: '' };
  if (P.customPlan) delete P.customPlan.maintenance; // maintenance now lives at project level (all plans)
  { const C = P.customPlan; // older shape (list of years + factor tables) -> current shape (year range, one % per year, down-payment price drop, maintenance)
    if (C && !('yearPct' in C)) { const ys = C.yearsFactor ? Object.keys(C.yearsFactor).map(Number).sort((a, b) => a - b) : [3, 10];
      C.years = { min: C.years?.mode === 'range' ? C.years.min : ys[0], max: C.years?.mode === 'range' ? C.years.max : ys[ys.length - 1] }; C.yearPct = 3;
      C.down = { min: 0, max: 100, def: C.down?.def ?? 20 }; C.downDrop = { perPct: 10, dropPct: 2 };
      C.frequencies = [...new Set((C.frequencies || []).map(f => f === 'semi' ? 'yearly' : f))]; if (!C.frequencies.length) C.frequencies = ['monthly', 'quarterly', 'yearly'];
      delete C.yearsFactor; delete C.freqFactor; if (C.extras) delete C.extras.factor; } }
  if (P.customPlan && !P.customPlan.semiOpt) { const C = P.customPlan; C.semiOpt = true; if (!C.frequencies.includes('semi')) C.frequencies = ['monthly', 'quarterly', 'semi', 'yearly'].filter(f => f === 'semi' || C.frequencies.includes(f)); } // one-time: semi-annual installment option added; keeps the admin's other choices
  if (!P.ppm) { // old model: one ppm2 per unit x plan factor -> average per floor+location+plan
    P.ppm = {}; const acc = {};
    for (const u of us) { const loc = u.loc ?? (u.front ? 'front' : 'back'); if (!(u.ppm2 > 0)) continue;
      for (const pl of P.plans) { const f = pl.priceFactor ?? (pl.kind === 'cash' ? 1 - (pl.discountPct || 0) / 100 : 1), k = `${u.floor}|${loc}|${pl.id}`; (acc[k] ||= []).push(u.ppm2 * f); } }
    for (const [k, v] of Object.entries(acc)) P.ppm[k] = Math.round(v.reduce((a, b) => a + b, 0) / v.length / 100) * 100;
  }
  for (const u of us) { if (u.loc === undefined) u.loc = u.front ? 'front' : 'back'; delete u.front; delete u.ppm2; }
  for (const pl of P.plans) {
    delete pl.priceFactor; delete pl.discountPct;
    for (const x of pl.payments || []) { x.type ||= 'pct'; if (x.mode === 'every') { if (!PAY_FREQS.includes(x.every)) x.every = 'quarterly'; } delete x.count; }
  }
  return doc;
}
const fresh = () => ({ rev: 0, units: Object.fromEntries(Object.entries(clone(seedUnits)).map(([k, u]) => [k, { ...u, rev: 0 }])), project: clone(seedProject), users: clone(seedUsers), titles: [], audit: [], discounts: [], conflicts: [], resets: {}, pendingEmail: {} });
const freshDoc = () => migrate(fresh());
function fill(dst, src) {
  if (Array.isArray(dst)) { dst.length = 0; dst.push(...src); return; }
  for (const k of Object.keys(dst)) if (!(k in src)) delete dst[k];
  Object.assign(dst, src);
}
function apply(doc) {
  db.rev = doc.rev; db.ws = doc.ws === 't' ? 't' : 'r';
  for (const code of Object.keys(db.units)) if (!doc.units[code]) delete db.units[code];
  for (const [code, u] of Object.entries(doc.units)) { const cur = db.units[code] || (db.units[code] = {}); fill(cur, u); }
  fill(db.project, doc.project);
  const old = new Map(db.users.map(u => [u.id, u]));
  const next = doc.users.map(u => { u = { ...u, perms: effPerms(u) }; const cur = old.get(u.id); if (!cur) return u; fill(cur, u); return cur; });
  fill(db.users, next);
  for (const k of ['audit', 'discounts', 'conflicts']) fill(db[k], doc[k]);
  fill(db.titles, doc.titles || []);
  jobsState.hidden = db.project.hiddenJobs || [];
  fill(db.resets, doc.resets); fill(db.pendingEmail, doc.pendingEmail);
}
function read() {
  try { const raw = JSON.parse(localStorage.getItem(KEY)); if (!raw || !raw.units) return null;
    const f = fresh(); // tolerate documents written by older builds
    return migrate({ ...f, ...raw, units: { ...f.units, ...raw.units }, project: { ...f.project, ...raw.project } });
  } catch (e) { return null; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch (e) { return false; } }
apply(read() || freshDoc());
if (!localStorage.getItem(KEY)) save();
window.addEventListener('storage', e => { if (e.key === KEY) { const d = read(); if (d) { apply(d); notify(); } } }); // live sync between open tabs/devices
function notify() { subs.forEach(f => f(db)); }
export const onChange = fn => (subs.add(fn), () => subs.delete(fn));
export const commitHooks = new Set(); // the sync layer listens here and sends every change to the server
const commit = () => { db.rev++; save(); notify(); commitHooks.forEach(f => f()); };
/** Server mode: data and logins live on the server (set by sync.js). Passwords never reach this device. */
export const mode = { server: false };
/** Whole document (what is sent to the server). */
export const exportDoc = () => clone(db);
/** A document that came from the server replaces local data (objects keep their identity so the UI keeps working). */
/** A server document the way this device stores it (same upgrades as applyRemote), so «changed locally?» compares like with like. */
export const normDoc = doc => migrate(clone(doc));
export function applyRemote(doc) { apply(migrate(clone(doc))); save(); notify(); }
/** First-time setup of a real server: demo data + ONE admin account. */
export function seedDoc({ username, name, email, password }) {
  const d = freshDoc(), a = d.users.find(u => u.role === 'admin') || d.users[0];
  Object.assign(a, { username, name, email, password, mustChange: false, active: true, role: 'admin' });
  d.users = [a]; d.audit = []; d.conflicts = []; d.discounts = []; return d;
}
/** Reset the whole demo (admin tool for testing). */
export function resetDemo() { apply(freshDoc()); commit(); }

/* ---------------- helpers ---------------- */
const ok = (x = {}) => ({ ok: true, ...x });
const err = code => ({ err: code });
export const isAdmin = u => u?.role === 'admin';
/** The super admin (the owner): his data is the reference the test accounts are reset to. He never appears in employee lists. */
export const isSuper = u => u?.superAdmin === true && db.ws === 'r';
export const staff = () => db.users.filter(u => !u.superAdmin);
/** The TEST workspace (accounts given to people trying the tools): its data is rebuilt from the real data every hour. */
export const isTestSpace = () => db.ws === 't';
export const can = (u, what) => {
  if (!u) return false; if (u.role === 'admin') return true;
  const p = u.perms || {};
  if (what.startsWith('status:')) return (p.statuses || []).includes(what.slice(7));
  return { area: p.editArea, price: p.editPrice, plans: p.managePlans, custom: p.customPlan, phases: p.managePhases }[what] === true;
};
export const userById = id => db.users.find(u => u.id === id);
/** Launch phases (مراحل الطرح): a unit in a CLOSED phase is shown to clients and in the sales tool as reserved (never changes a sold / reserved unit). */
export const phaseOf = u => (u?.phase && db.project.phases?.find(p => p.id === u.phase)) || null;
export const heldByPhase = u => { const p = phaseOf(u); return !!(p && !p.open && u.status === 'available'); };
export const effStatus = u => heldByPhase(u) ? 'reserved' : u.status;
const log = (actor, action, target, detail) => { db.audit.unshift({ id: uid('a'), at: now(), by: actor?.id || null, byName: actor?.name || '—', action, target: target || '', detail: detail || null }); { const cut = Date.now() - 365 * 864e5; while (db.audit.length > 1000 || (db.audit.length && Date.parse(db.audit[db.audit.length - 1].at) < cut)) db.audit.pop(); } };
const emailOk = e => /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/.test(e);
const normU = s => String(s || '').trim().toLowerCase();
const normE = s => String(s || '').trim().toLowerCase();
const pwOk = p => typeof p === 'string' && p.length >= 4;
/** Price per m² of a unit under one plan: set in the dashboard by floor + location + plan (0 = not set yet). */
export const ppmKey = (floor, loc, planId) => `${floor}|${loc}|${planId}`;
export const ppmFor = (u, planId) => +db.project.ppm?.[ppmKey(u.floor, u.loc, planId)] || 0;
/** The plan whose price is the unit's "list price": the admin's default plan (or the first plan that has a price). */
export const basePlanId = u => { const P = db.project; if (ppmFor(u, P.defaultPlanId)) return P.defaultPlanId; return (P.plans.find(p => ppmFor(u, p.id)) || {}).id; };
export const listPriceOf = u => { const id = basePlanId(u); return id ? Math.round(u.area * ppmFor(u, id)) : 0; };
/** Value of a unit in the numbers (stock value, sales): a SOLD unit counts at the price it was sold on (its sale record), any other unit (and a unit sold before sale records existed) at the default plan's price. */
export const unitValue = u => (u.status === 'sold' && u.sale?.value > 0) ? u.sale.value : listPriceOf(u);
/** Latest APPROVED discount (%) on a unit, applied to every plan's price inside the tool. */
const approvedPct = code => (db.discounts.find(d => d.code === code && d.state === 'approved') || {}).pct || 0;
/** Discount the employee applied himself inside the tool, per unit (this device/session only; reset with a new client). */
export const empDisc = {};
export const setEmpDisc = (code, pct) => { if (pct > 0) empDisc[code] = pct; else delete empDisc[code]; };
export const clearEmpDisc = () => { for (const k of Object.keys(empDisc)) delete empDisc[k]; };
/** Total discount (%) applied to a unit's prices: the approved one and the employee's own, combined. */
export const discountPct = code => { const a = approvedPct(code), e = empDisc[code] || 0; return Math.round((1 - (1 - a / 100) * (1 - e / 100)) * 10000) / 100; };
export const locById = id => db.project.locations.find(l => l.id === id);
export const locName = (u, lang) => { const l = locById(u.loc); return l ? (l[lang] || l.ar) : '—'; };

/* ---------------- auth & accounts ---------------- */
export function login(id, password) {
  const k = normU(id), u = db.users.find(x => x.username === k || (x.email && normE(x.email) === k));
  if (mode.server) return err('badLogin');
  if (!u || u.password !== password) return err('badLogin');
  if (!u.active) return err('disabled');
  log(u, 'auth.login', u.username); commit();
  return ok({ user: u, mustChange: !!u.mustChange });
}
/** Change own password: needs the old one. */
export function changePassword(userId, oldPw, newPw) {
  const u = userById(userId); if (!u) return err('nf'); if (!mode.server && u.password !== oldPw) return err('oldWrong'); if (!pwOk(newPw)) return err('pwShort'); if (newPw === oldPw) return err('pwSame');
  u.password = newPw; if (mode.server) u.oldPassword = oldPw; u.mustChange = false; log(u, 'pw.change', u.username); commit(); return ok();
}
/** Admin sets a temporary password; the user must change it at next sign-in. */
export function adminResetPassword(actor, userId) {
  if (!isAdmin(actor)) return err('denied'); const u = userById(userId); if (!u) return err('nf'); if (userId !== actor.id && !outranks(actor, u, db.titles)) return err('levelDenied');
  const temp = 'T' + num() + 'x'; u.password = temp; u.mustChange = true; log(actor, 'pw.reset', u.username); commit(); return ok({ temp });
}
/** Forgot password: a code goes to the user's email (demo returns it so the UI can show it; a server will only email it). */
export function requestPasswordReset(email) {
  if (mode.server) return err('noEmailYet');
  const u = db.users.find(x => x.email && normE(x.email) === normE(email));
  if (!u || !u.active) return ok({ sent: true }); // never reveal whether an email exists
  const code = num(); db.resets[u.id] = { code, exp: now() + 15 * 60 * 1000 }; log(u, 'pw.forgot', u.username); commit(); return ok({ sent: true, demoCode: code });
}
export function completePasswordReset(email, code, newPw) {
  const u = db.users.find(x => x.email && normE(x.email) === normE(email)), r = u && db.resets[u.id];
  if (!r || r.code !== String(code).trim() || r.exp < now()) return err('badCode'); if (!pwOk(newPw)) return err('pwShort');
  u.password = newPw; u.mustChange = false; delete db.resets[u.id]; log(u, 'pw.reset.done', u.username); commit(); return ok();
}
const emailTaken = (e, exceptId) => db.users.some(x => x.id !== exceptId && x.email && normE(x.email) === normE(e));
/** Own email change: if an email exists, a confirmation code goes to the EXISTING email first. */
export function requestEmailChange(user, newEmail) {
  const e = normE(newEmail); if (!emailOk(e)) return err('emailBad'); if (emailTaken(e, user.id)) return err('emailTaken');
  if (mode.server || !user.email) { const had = user.email; user.email = e; log(user, had ? 'email.change' : 'email.set', user.username, { to: e }); commit(); return ok({ done: true }); }
  const code = num(); db.pendingEmail[user.id] = { email: e, code, exp: now() + 15 * 60 * 1000 }; commit(); return ok({ sentTo: user.email, demoCode: code });
}
export function confirmEmailChange(user, code) {
  const p = db.pendingEmail[user.id]; if (!p || p.code !== String(code).trim() || p.exp < now()) return err('badCode');
  const from = user.email; user.email = p.email; delete db.pendingEmail[user.id]; log(user, 'email.change', user.username, { from, to: p.email }); commit(); return ok();
}
export function updateProfile(user, { name, username }) {
  const patch = {};
  if (name != null) { if (!isAdmin(user)) return err('denied'); const n = String(name).trim(); if (!n) return err('nameEmpty'); patch.name = n; }
  if (username != null) { const k = normU(username); if (!/^[a-z0-9._-]{3,}$/.test(k)) return err('userBad'); if (db.users.some(x => x.id !== user.id && x.username === k)) return err('userTaken'); patch.username = k; }
  const from = { name: user.name, username: user.username }; Object.assign(user, patch); log(user, 'profile.update', user.username, { from, to: patch }); commit(); return ok();
}

/* ---------------- users (admin) ---------------- */
/** May `actor` create or edit an account that has this role / title? (never his own level or above; project admins only by the hidden super admin; one general manager) */
function levelErr(actor, role, title, exceptId) {
  const to = { role, title }; if (!outranks(actor, to, db.titles)) return role === 'admin' ? 'adminDenied' : 'roleDenied';
  if (title === GM_ID && db.users.some(u => u.title === GM_ID && u.id !== exceptId)) return 'gmOnce';
  if (title && title !== GM_ID && !db.titles.some(t => t.id === title)) return 'badTitle';
  return null;
}
export function addUser(actor, { name, username, email, role, title, password, perms }) {
  const un = normU(username), em = normE(email);
  const e0 = levelErr(actor, role, title); if (e0) return err(e0);
  if (!String(name || '').trim()) return err('nameEmpty'); if (!/^[a-z0-9._-]{3,}$/.test(un)) return err('userBad'); if (db.users.some(x => x.username === un)) return err('userTaken');
  if (em && !emailOk(em)) return err('emailBad'); if (em && emailTaken(em)) return err('emailTaken');
  if (role === 'admin' && !em) return err('adminEmail'); if (!pwOk(password)) return err('pwShort');
  const pm = effPerms({ role, perms: { ...(perms || {}), v: 2 } }); if (grantsAbove(actor, null, pm)) return err('permDenied');
  const u = { id: uid('u'), username: un, password, name: String(name).trim(), email: em, role, ...(title ? { title } : {}), active: true, mustChange: true, perms: pm, createdAt: now() };
  db.users.push(u); log(actor, 'user.add', un, { role, title }); commit(); return ok({ user: u });
}
const activeAdmins = () => db.users.filter(u => u.role === 'admin' && u.active);
export function updateUser(actor, id, patch) {
  const u = userById(id); if (!u) return err('nf');
  if (id !== actor.id && !outranks(actor, u, db.titles)) return err('levelDenied');
  if (id === actor.id && !isAdmin(actor)) return err('denied');
  const from = {}, to = {};
  const set = (k, v) => { from[k] = u[k]; to[k] = v; if (v === undefined) delete u[k]; else u[k] = v; };
  if ('name' in patch) { const n = String(patch.name).trim(); if (!n) return err('nameEmpty'); set('name', n); }
  if ('username' in patch) { const k = normU(patch.username); if (!/^[a-z0-9._-]{3,}$/.test(k)) return err('userBad'); if (db.users.some(x => x.id !== id && x.username === k)) return err('userTaken'); set('username', k); }
  if ('email' in patch) { const e = normE(patch.email); if (e && !emailOk(e)) return err('emailBad'); if (e && emailTaken(e, id)) return err('emailTaken'); if (!e && u.role === 'admin') return err('adminEmail'); set('email', e); }
  if ('role' in patch && (patch.role !== u.role || (patch.title || '') !== (u.title || ''))) {
    if (id !== actor.id) { const e0 = levelErr(actor, patch.role, patch.title, id); if (e0) return err(e0); }
    if (u.role === 'admin' && patch.role !== 'admin' && activeAdmins().length < 2) return err('lastAdmin'); if (patch.role === 'admin' && !u.email) return err('adminEmail');
    set('role', patch.role); set('title', patch.title || undefined);
  }
  if ('active' in patch && patch.active !== u.active) { if (!patch.active && (u.id === actor.id || (u.role === 'admin' && activeAdmins().length < 2))) return err('lastAdmin'); set('active', patch.active); }
  if ('perms' in patch) { const p = patch.perms; p.maxDiscountPct = Math.max(0, Math.min(100, +p.maxDiscountPct || 0)); const np = { ...effPerms(u), ...p, v: 2 }; if (grantsAbove(actor, effPerms(u), np)) return err('permDenied'); set('perms', np); }
  log(actor, 'user.update', u.username, { from, to }); commit(); return ok();
}
export function deleteUser(actor, id) {
  if (!isAdmin(actor)) return err('denied'); const u = userById(id); if (!u) return err('nf');
  if (u.id === actor.id) return err('selfDelete'); if (!outranks(actor, u, db.titles)) return err('levelDenied'); if (u.role === 'admin' && activeAdmins().length < 2) return err('lastAdmin');
  db.users.splice(db.users.indexOf(u), 1); delete db.resets[id]; delete db.pendingEmail[id]; log(actor, 'user.delete', u.username); commit(); return ok();
}

/* ---------------- job titles (added by the project admin; the four built-in jobs are fixed) ---------------- */
const titleErr = (name, level, exceptId) => { const n = String(name || '').trim(); if (!n || n.length > 40) return 'nameEmpty'; if (!TITLE_LEVELS.includes(level)) return 'badTitle';
  if (db.titles.some(t => t.id !== exceptId && t.name === n)) return 'titleTaken'; return null; };
export function addTitle(actor, { name, level, perms }) {
  if (!isAdmin(actor)) return err('denied'); const e0 = titleErr(name, level); if (e0) return err(e0); if (db.titles.length >= 40) return err('badTitle');
  const t = { id: uid('t'), name: String(name).trim(), level, perms: { ...effPerms({ role: levelRole(level), perms: perms || {} }), v: 2 } };
  db.titles.push(t); log(actor, 'title.add', t.name, { level }); commit(); return ok({ title: t });
}
export function updateTitle(actor, id, patch) {
  if (!isAdmin(actor)) return err('denied'); const t = db.titles.find(x => x.id === id); if (!t) return err('nf');
  const name = 'name' in patch ? patch.name : t.name, level = 'level' in patch ? patch.level : t.level, e0 = titleErr(name, level, id); if (e0) return err(e0);
  if (level !== t.level) { if (levelRole(level) !== levelRole(t.level) && db.users.some(u => u.title === id)) return err('titleInUse'); t.level = level; }
  t.name = String(name).trim(); if ('perms' in patch) t.perms = { ...effPerms({ role: levelRole(t.level), perms: patch.perms }), v: 2 };
  log(actor, 'title.update', t.name); commit(); return ok();
}
export function deleteTitle(actor, id) {
  if (!isAdmin(actor)) return err('denied'); const t = db.titles.find(x => x.id === id); if (!t) return err('nf');
  for (const u of db.users) if (u.title === id) delete u.title; // the people stay (role and permissions unchanged), only the job title goes
  db.titles.splice(db.titles.indexOf(t), 1); log(actor, 'title.delete', t.name); commit(); return ok();
}
/** Delete a built-in job (general manager, sales manager, sales rep; never «admin»): it is hidden from the lists and removed from the accounts that carry it. Role and permissions of those accounts stay as they are. */
export function deleteBuiltinJob(actor, key) {
  if (!isAdmin(actor)) return err('denied'); if (!['gm', 'manager', 'rep'].includes(key)) return err('badTitle');
  const hid = db.project.hiddenJobs ||= []; if (!hid.includes(key)) hid.push(key); jobsState.hidden = hid;
  if (key === 'gm') for (const u of db.users) if (u.title === 'gm') delete u.title;
  log(actor, 'title.delete', key); commit(); return ok();
}

/* ---------------- units ---------------- */
const FIELD_PERM = { status: p => `status:${p.status}`, area: () => 'area', dims: () => 'area', phase: () => 'phases', sale: p => p.sale ? 'status:sold' : null };
const SALE_KINDS = ['plan', 'custom', 'ppm'];
/** A sale record says HOW a unit was sold: on a registered plan, on a custom plan (its data) or at a price per m² typed directly. */
const saleOk = x => x === null || (x && typeof x === 'object' && SALE_KINDS.includes(x.kind) && x.value > 0 && isFinite(x.value));
/** Edit one unit. `baseRev` = the revision the editor saw: if someone else changed the unit meanwhile, the first change wins and this one goes to the higher-up (conflicts). */
export function updateUnit(actor, code, patch, baseRev) {
  const u = db.units[code]; if (!u) return err('nf');
  for (const k of Object.keys(patch)) {
    if (k === 'loc' || k === 'acts') { if (!isAdmin(actor)) return err('denied'); if (k === 'loc' && patch.loc && !locById(patch.loc)) return err('badField'); continue; }
    if (!FIELD_PERM[k]) return err('badField'); { const need = FIELD_PERM[k](patch); if (need && !can(actor, need)) return err('denied'); }
  }
  if ('area' in patch && !(patch.area > 0)) return err('numBad');
  if ('phase' in patch && patch.phase && !(db.project.phases || []).some(x => x.id === patch.phase)) return err('badField');
  if ('dims' in patch && !(patch.dims[0] > 0 && patch.dims[1] > 0)) return err('numBad');
  if ('status' in patch && !['available', 'reserved', 'sold'].includes(patch.status)) return err('badField');
  if ('sale' in patch && !saleOk(patch.sale)) return err('badField');
  if ('sale' in patch && patch.sale && (patch.status || u.status) !== 'sold') return err('badField');
  if (patch.status && patch.status !== 'sold' && u.sale && !('sale' in patch)) patch.sale = null; // a unit that is no longer sold loses its sale record
  if (baseRev != null && baseRev !== u.rev) {
    db.conflicts.unshift({ id: uid('c'), at: now(), code, by: actor.id, byName: actor.name, byRole: actor.role, patch, from: Object.fromEntries(Object.keys(patch).map(k => [k, u[k]])), state: 'open' });
    log(actor, 'unit.conflict', code, { patch }); commit(); return ok({ conflict: true });
  }
  const from = {}, to = {};
  for (const k of Object.keys(patch)) if (JSON.stringify(u[k]) !== JSON.stringify(patch[k])) { from[k] = u[k]; to[k] = patch[k]; u[k] = patch[k]; }
  if (!Object.keys(to).length) return ok({ same: true });
  u.rev++; u.updatedBy = actor.id; u.updatedAt = now(); log(actor, 'unit.update', code, { from, to }); commit(); return ok();
}
/** Higher-up resolves a conflicting edit: apply it anyway or dismiss it. admin > manager > rep. */
export function canResolveConflict(actor, c) { return isAdmin(actor) || (actor.role === 'manager' && c.byRole === 'rep'); }
export function resolveConflict(actor, id, apply) {
  const c = db.conflicts.find(x => x.id === id); if (!c || c.state !== 'open') return err('nf'); if (!canResolveConflict(actor, c)) return err('denied');
  const u = db.units[c.code];
  if (apply && u) { const from = {}; for (const k of Object.keys(c.patch)) { from[k] = u[k]; u[k] = c.patch[k]; } u.rev++; u.updatedBy = actor.id; u.updatedAt = now(); log(actor, 'unit.update', c.code, { from, to: c.patch, viaConflict: true }); }
  c.state = apply ? 'applied' : 'dismissed'; c.by2 = actor.name; c.at2 = now(); log(actor, apply ? 'conflict.apply' : 'conflict.dismiss', c.code); commit(); return ok();
}

/* ---------------- open conflicts (edit conflicts waiting for a higher-up) ---------------- */
export const conflictsFor = actor => db.conflicts.filter(c => c.state === 'open' && canResolveConflict(actor, c));

/* ---------------- plans & project settings ---------------- */
const planErr = p => {
  if (p.kind === 'cash') return null; // its price comes only from the price-per-m² grid
  if (!(Number.isInteger(p.years) && p.years >= 1 && p.years <= 30)) return 'numBad';
  if (!(p.down >= 0 && p.down <= 100)) return 'numBad';
  if (!['monthly', 'quarterly', 'semi', 'none'].includes(p.freq)) return 'numBad';
  const pays = p.payments || [];
  for (const x of pays) {
    if (!String(x.name).trim() || !['pct', 'amt'].includes(x.type) || !['once', 'every'].includes(x.mode)) return 'numBad';
    if (x.type === 'pct' ? !(x.pct > 0 && x.pct <= 100) : !(x.amt > 0)) return 'numBad';
    if (x.mode === 'every' && !PAY_FREQS.includes(x.every)) return 'numBad';
  }
  const tot = planPayTotalPct(p) + p.down;
  if (tot > 100.0001) return 'plan100';
  return null;
};
/** Total % of the price covered by percentage-type named payments (each repeated over the plan duration when recurring). */
export const planPayTotalPct = p => (p.payments || []).reduce((s, x) => s + (x.type === 'pct' ? x.pct * payCount(x, p) : 0), 0);
/** Create or update a registered plan. Cash plans: priceFactor follows the discount. */
export function savePlan(actor, plan) {
  if (!can(actor, 'plans')) return err('denied');
  const p = clone(plan); if (p.kind === 'cash') { p.years = 0; delete p.payments; delete p.down; delete p.freq; }
  delete p.priceFactor; delete p.discountPct;
  const e = planErr(p); if (e) return err(e);
  const list = db.project.plans, i = list.findIndex(x => x.id === p.id);
  if (i < 0) { p.id = p.id || uid('p'); list.push(p); log(actor, 'plan.add', p.id, { plan: p }); } else { log(actor, 'plan.update', p.id, { from: list[i], to: p }); list[i] = p; }
  commit(); return ok({ plan: p });
}
export function deletePlan(actor, id) {
  if (!can(actor, 'plans')) return err('denied'); const list = db.project.plans; if (list.length < 2) return err('lastPlan');
  const i = list.findIndex(x => x.id === id); if (i < 0) return err('nf'); const [gone] = list.splice(i, 1); for (const k of Object.keys(db.project.ppm)) if (k.endsWith('|' + id)) delete db.project.ppm[k]; // its price column disappears
  if (db.project.defaultPlanId === id) db.project.defaultPlanId = (list.find(p => p.kind !== 'cash') || list[0]).id; log(actor, 'plan.delete', id, { plan: gone }); commit(); return ok();
}
export function movePlan(actor, id, dir) {
  if (!can(actor, 'plans')) return err('denied'); const l = db.project.plans, i = l.findIndex(x => x.id === id), j = i + dir; if (i < 0 || j < 0 || j >= l.length) return ok();
  [l[i], l[j]] = [l[j], l[i]]; log(actor, 'plan.move', id); commit(); return ok();
}
/** Reorder the plans to the given id order (drag and drop). */
export function reorderPlans(actor, ids) {
  if (!can(actor, 'plans')) return err('denied'); const l = db.project.plans, by = new Map(l.map(p => [p.id, p])), next = ids.map(i => by.get(i)).filter(Boolean);
  if (next.length !== l.length) return err('nf'); db.project.plans = next; log(actor, 'plan.move', ids[0]); commit(); return ok();
}
export function setDefaultPlan(actor, id) {
  if (!isAdmin(actor)) return err('denied'); if (!db.project.plans.some(p => p.id === id)) return err('nf'); db.project.defaultPlanId = id; log(actor, 'plan.default', id); commit(); return ok();
}
/** Custom-plan pricing parameters (admin only): years range, one % per year, down-payment range + price drop, allowed installment systems / extra payments (no price effect), maintenance payment. */
export function saveCustomPlan(actor, cfg) {
  if (!isAdmin(actor)) return err('denied'); const c = clone(cfg);
  c.years.min = Math.round(+c.years.min); c.years.max = Math.round(+c.years.max); if (!(c.years.min >= 1 && c.years.max > c.years.min && c.years.max <= 40)) return err('yearsBad');
  if (!(+c.yearPct >= 0 && +c.yearPct <= 100)) return err('numBad');
  if (!(c.down.min >= 0 && c.down.max <= 100 && c.down.min < c.down.max && c.down.def >= c.down.min && c.down.def <= c.down.max)) return err('numBad');
  if (!(+c.downDrop.perPct > 0 && +c.downDrop.perPct <= 100 && +c.downDrop.dropPct >= 0 && +c.downDrop.dropPct <= 100)) return err('numBad');
  if (!c.frequencies.length || !c.extras.kinds.length) return err('numBad');
  c.frequencies = ['monthly', 'quarterly', 'semi', 'yearly'].filter(f => c.frequencies.includes(f));
  delete c.maintenance;
  log(actor, 'custom.update', 'customPlan', { from: db.project.customPlan, to: c }); db.project.customPlan = c; commit(); return ok();
}
/** Maintenance payment (admin only): paid on top of the unit price, in every plan (registered + custom). Enable/disable, % or fixed amount, due-when text. */
export function saveMaintenance(actor, cfg) {
  if (!isAdmin(actor)) return err('denied'); const m = clone(cfg);
  if (!['pct', 'amt'].includes(m.type) || (m.on && !(m.type === 'pct' ? m.pct > 0 && m.pct <= 100 : m.amt > 0))) return err('numBad');
  log(actor, 'maint.update', 'maintenance', { from: db.project.maintenance, to: m }); db.project.maintenance = m; commit(); return ok();
}
/* ---------------- unit locations & price per m² grid ---------------- */
const locErr = l => !String(l.ar || '').trim() || !String(l.en || '').trim() ? 'nameEmpty' : null;
export function addLocation(actor, { ar, en }) {
  if (!isAdmin(actor)) return err('denied'); const e = locErr({ ar, en }); if (e) return err(e);
  const l = { id: uid('l'), ar: ar.trim(), en: en.trim() }; db.project.locations.push(l); log(actor, 'loc.add', l.ar, { loc: l }); commit(); return ok({ loc: l });
}
export function renameLocation(actor, id, { ar, en }) {
  if (!isAdmin(actor)) return err('denied'); const l = locById(id); if (!l) return err('nf'); const e = locErr({ ar, en }); if (e) return err(e);
  const from = { ar: l.ar, en: l.en }; l.ar = ar.trim(); l.en = en.trim(); log(actor, 'loc.rename', l.ar, { from, to: { ar: l.ar, en: l.en } }); commit(); return ok();
}
/** Deleting a location: its units become "no location" (admin picks another) and its price rows disappear. */
export function deleteLocation(actor, id) {
  if (!isAdmin(actor)) return err('denied'); const L = db.project.locations, i = L.findIndex(l => l.id === id); if (i < 0) return err('nf'); if (L.length < 2) return err('lastLoc');
  const [gone] = L.splice(i, 1); let n = 0;
  for (const u of Object.values(db.units)) if (u.loc === id) { u.loc = ''; u.rev++; n++; }
  for (const k of Object.keys(db.project.ppm)) if (k.split('|')[1] === id) delete db.project.ppm[k];
  log(actor, 'loc.delete', gone.ar, { units: n }); commit(); return ok({ units: n });
}
export const unitsAt = id => Object.values(db.units).filter(u => u.loc === id).length;
/** Set (or clear, with null/0) one cell of the price-per-m² grid: floor x location x plan. */
export function setPpm(actor, floor, loc, planId, value) {
  if (!can(actor, 'price')) return err('denied');
  if (!db.project.floors.some(f => f.code === floor) || !locById(loc) || !db.project.plans.some(p => p.id === planId)) return err('nf');
  const k = ppmKey(floor, loc, planId), v = value == null || value === 0 ? null : Math.round(+value); if (v != null && !(v > 0)) return err('numBad');
  const from = db.project.ppm[k] ?? null; if (from === v) return ok({ same: true });
  if (v == null) delete db.project.ppm[k]; else db.project.ppm[k] = v;
  log(actor, 'ppm.set', `${floor} · ${locById(loc).ar} · ${planId}`, { from, to: v }); commit(); return ok();
}
export function saveProject(actor, patch) {
  if (!isAdmin(actor)) return err('denied'); const p = db.project;
  if ('name' in patch) { if (!String(patch.name).trim()) return err('nameEmpty'); p.name = String(patch.name).trim(); }
  if ('currency' in patch) { if (!patch.currency.ar.trim() || !patch.currency.en.trim()) return err('nameEmpty'); p.currency = { ar: patch.currency.ar.trim(), en: patch.currency.en.trim() }; }
  if ('mapImage' in patch) p.mapImage = patch.mapImage ? String(patch.mapImage) : null;
  if ('highlights' in patch) p.highlights = clone(patch.highlights);
  if ('landmarks' in patch) p.landmarks = clone(patch.landmarks);
  if ('plan' in patch) { const q = patch.plan; if (!['top', 'bottom', 'left', 'right'].includes(q.frontSide) || !isFinite(q.northDeg)) return err('numBad'); const st = {}; for (const k of ['front', 'right', 'left', 'back']) { const v = q.streets?.[k] || p.plan.streets?.[k] || { ar: '', en: '' }; st[k] = { ar: String(v.ar || '').trim(), en: String(v.en || '').trim() }; } p.plan = { frontSide: q.frontSide, northDeg: ((Math.round(q.northDeg) % 360) + 360) % 360, streets: st }; }
  log(actor, 'project.update', p.name, { keys: Object.keys(patch) }); commit(); return ok();
}

/** Number of units on the home page is always computed, never typed. */
export const autoCount = id => id === 'units' ? Object.keys(db.units).length : null;

/* ---------------- clients (data lives on the server; the dashboard only logs the actions here) ---------------- */
export function saveClientSources(actor, list) {
  if (!isAdmin(actor)) return err('denied'); const out = [];
  for (const x of list) { const ar = String(x.ar || '').trim(), en = String(x.en || '').trim(); if (!ar || !en) return err('nameEmpty'); out.push({ id: x.id || uid('s'), ar, en }); }
  if (!out.length) return err('lastSource'); db.project.clientSources = out; log(actor, 'client.sources', 'sources'); commit(); return ok();
}
/** Follow-up WhatsApp message templates (admin only). */
export function saveWaTemplates(actor, list) {
  if (!isAdmin(actor)) return err('denied'); const out = [];
  for (const x of list) { const name = String(x.name || '').trim(), text = String(x.text || '').trim(); if (!name || !text) return err('nameEmpty'); out.push({ id: x.id || uid('w'), name: name.slice(0, 60), text: text.slice(0, 1000) }); }
  db.project.waTemplates = out; log(actor, 'client.templates', 'templates'); commit(); return ok();
}
/** Company default wording of the quote message sent by WhatsApp ('wa') or e-mail ('mail'), per language; empty = the built-in text. */
export function saveQuoteTpl(actor, kind, val) {
  if (!isAdmin(actor)) return err('denied'); if (!['wa', 'mail'].includes(kind)) return err('badField');
  const q = { ...(db.project.quoteTpl || {}) }, v = { ar: String(val?.ar || '').trim().slice(0, 1500), en: String(val?.en || '').trim().slice(0, 1500) };
  if (v.ar || v.en) q[kind] = v; else delete q[kind]; db.project.quoteTpl = q; log(actor, 'client.templates', 'quote.' + kind); commit(); return ok();
}
/** The signed-in user's own message templates ({follow:[…]} WhatsApp follow-ups, {wa:{ar,en}} / {mail:{ar,en}} quote wording). null removes the personal copy and brings back the company default. */
export function saveMyTemplates(user, patch) {
  const u = db.users.find(x => x.id === user.id); if (!u) return err('nf'); const t = { ...(u.tpl || {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v == null) { delete t[k]; continue; }
    if (k === 'follow' && Array.isArray(v)) { const out = []; for (const x of v) { const name = String(x.name || '').trim(), text = String(x.text || '').trim(); if (!name || !text) return err('nameEmpty'); out.push({ id: x.id || uid('w'), name: name.slice(0, 60), text: text.slice(0, 1000) }); } t.follow = out; }
    else if (k === 'wa' || k === 'mail') t[k] = v;
    else return err('badField');
  }
  u.tpl = t; log(u, 'profile.templates', u.username); commit(); return ok();
}
/** Which client fields are mandatory on the send screen (name / phone / source / meeting); everything else stays optional. */
export function saveClientRules(actor, keys) {
  if (!isAdmin(actor)) return err('denied'); const out = {};
  for (const k of ['name', 'phone', 'source', 'meeting']) out[k] = keys.includes(k);
  db.project.clientRequired = out; log(actor, 'client.rules', 'rules'); commit(); return ok();
}
/** Record a client action in the activity log (e.g. 'client.call'). */
export function logClient(actor, action, target, detail) { log(actor, action, target, detail); commit(); }

/* ---------------- completeness: cells other tables depend on ---------------- */
/** Rows of the price grid: every floor x location that has units. */
export const ppmRows = () => { const P = db.project, us = Object.values(db.units); return P.floors.flatMap(f => P.locations.filter(l => us.some(u => u.floor === f.code && u.loc === l.id)).map(l => ({ f: f.code, l }))); };
export const ppmMissing = () => ppmRows().reduce((n, { f, l }) => n + db.project.plans.filter(p => !db.project.ppm[ppmKey(f, l.id, p.id)]).length, 0);
/** Units that still lack a location or any price. */
export const unitsIncomplete = () => Object.values(db.units).filter(u => !u.loc || !(listPriceOf(u) > 0)).length;

/* ---------------- project photos (gallery; the starred ones also rotate on the home page) ---------------- */
/** Most gallery photos one project may hold (the server enforces the same limit). */
export const PHOTO_MAX = 30;
/** Photos that ship with the project files (assets/...) are fixed: nobody can delete them, and they do not count toward the limit. */
export const isFixedPhoto = p => typeof p?.src === 'string' && p.src.startsWith('assets/');
export const uploadedCount = () => db.project.photos.filter(p => !isFixedPhoto(p)).length;
export const homePhotos = () => { const l = db.project.photos.filter(p => p.home); return l.length ? l : db.project.photos.slice(0, 1); };
export function addPhoto(actor, src) {
  if (!isAdmin(actor)) return err('denied'); const P = db.project, ph = { id: uid('ph'), src, home: false };
  if (uploadedCount() >= PHOTO_MAX) return err('photoLimit');
  P.photos.push(ph); if (!save()) { P.photos.pop(); return err('storage'); }
  log(actor, 'photo.add', ph.id); commit(); return ok({ photo: ph });
}
export function deletePhoto(actor, id) {
  if (!isAdmin(actor)) return err('denied'); const L = db.project.photos, i = L.findIndex(p => p.id === id); if (i < 0) return err('nf'); if (isFixedPhoto(L[i])) return err('fixedPhoto'); if (L.length < 2) return err('lastPhoto');
  L.splice(i, 1); if (!L.some(p => p.home)) L[0].home = true; log(actor, 'photo.delete', id); commit(); return ok();
}
export function setPhotoHome(actor, id, on) {
  if (!isAdmin(actor)) return err('denied'); const L = db.project.photos, p = L.find(x => x.id === id); if (!p) return err('nf');
  if (!on && L.filter(x => x.home).length < 2) return err('lastHome'); p.home = !!on; log(actor, 'photo.home', id, { on: !!on }); commit(); return ok();
}

/** Reorder the photos to the given id order (drag and drop). */
export function reorderPhotos(actor, ids) {
  if (!isAdmin(actor)) return err('denied'); const L = db.project.photos, by = new Map(L.map(p => [p.id, p])), next = ids.map(i => by.get(i)).filter(Boolean);
  if (next.length !== L.length) return err('nf'); db.project.photos = next; log(actor, 'photo.move', ids[0]); commit(); return ok();
}
/** Move a photo one place earlier (dir -1) or later (+1); the gallery and the home-page rotation follow this order. */
export function movePhoto(actor, id, dir) {
  if (!isAdmin(actor)) return err('denied'); const L = db.project.photos, i = L.findIndex(p => p.id === id), j = i + dir; if (i < 0) return err('nf'); if (j < 0 || j >= L.length) return ok();
  [L[i], L[j]] = [L[j], L[i]]; log(actor, 'photo.move', id); commit(); return ok();
}

/* ---------------- quotes sent to clients (feeds the log statistics) ---------------- */
export function logQuote(actor, units, channel) {
  if (!actor) return; const snap = units.map(u => { const l = locById(u.loc); return { code: u.code, floor: u.floor, loc: u.loc, locAr: l?.ar || '', locEn: l?.en || '', acts: [...u.acts], area: u.area }; });
  log(actor, 'quote.send', snap.map(x => x.code).join(' · '), { channel, units: snap }); commit();
}

/* ---------------- launch phases (مراحل الطرح) ---------------- */
const phErr = name => !String(name || '').trim() ? 'nameEmpty' : null;
export function addPhase(actor, { name, codes = [] }) {
  if (!can(actor, 'phases')) return err('denied'); const e = phErr(name); if (e) return err(e); const nm = String(name).trim();
  if (db.project.phases.some(x => x.name === nm)) return err('phaseTaken');
  const ph = { id: uid('ph'), name: nm, open: false }; db.project.phases.push(ph);
  for (const c of codes) { const u = db.units[c]; if (u) { u.phase = ph.id; u.rev++; } }
  log(actor, 'phase.add', nm, { codes }); commit(); return ok({ phase: ph });
}
export function renamePhase(actor, id, name) {
  if (!can(actor, 'phases')) return err('denied'); const ph = db.project.phases.find(x => x.id === id); if (!ph) return err('nf'); const e = phErr(name); if (e) return err(e); const nm = String(name).trim();
  if (db.project.phases.some(x => x.id !== id && x.name === nm)) return err('phaseTaken');
  const from = ph.name; ph.name = nm; log(actor, 'phase.rename', nm, { from, to: nm }); commit(); return ok();
}
export function setPhaseOpen(actor, id, open) {
  if (!can(actor, 'phases')) return err('denied'); const ph = db.project.phases.find(x => x.id === id); if (!ph) return err('nf');
  ph.open = !!open; log(actor, open ? 'phase.open' : 'phase.close', ph.name); commit(); return ok();
}
/** The phase's units become exactly `codes` (units taken from another phase move; units dropped from this one have no phase). */
export function setPhaseUnits(actor, id, codes) {
  if (!can(actor, 'phases')) return err('denied'); const ph = db.project.phases.find(x => x.id === id); if (!ph) return err('nf'); const set = new Set(codes);
  for (const u of Object.values(db.units)) { const want = set.has(u.code) ? id : (u.phase === id ? '' : u.phase); if (want !== u.phase) { u.phase = want; u.rev++; } }
  log(actor, 'phase.units', ph.name, { codes: [...set] }); commit(); return ok();
}
export function deletePhase(actor, id) {
  if (!can(actor, 'phases')) return err('denied'); const L = db.project.phases, i = L.findIndex(x => x.id === id); if (i < 0) return err('nf');
  const [ph] = L.splice(i, 1); for (const u of Object.values(db.units)) if (u.phase === id) { u.phase = ''; u.rev++; }
  log(actor, 'phase.delete', ph.name); commit(); return ok();
}
