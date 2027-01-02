// Web Push for the installed iSALES app: VAPID (RFC 8292) + aes128gcm payload encryption (RFC 8291), all with WebCrypto, no library.
// The VAPID key pair is created on first use and kept in the D1 `kv` table (row `vapid`); secrets VAPID_PUBLIC / VAPID_PRIVATE_JWK, when present, take precedence.
const enc = new TextEncoder();
const b64u = buf => { const a = new Uint8Array(buf); let s = ''; for (const x of a) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = s => { const t = String(s).replace(/-/g, '+').replace(/_/g, '/'), p = t + '='.repeat((4 - t.length % 4) % 4), b = atob(p); return Uint8Array.from(b, c => c.charCodeAt(0)); };
const cat = (...xs) => { const o = new Uint8Array(xs.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of xs) { o.set(x, i); i += x.length; } return o; };
const SUBJECT = 'https://themall.workers.dev';

export async function vapidKeys(env) {
  if (env.VAPID_PUBLIC && env.VAPID_PRIVATE_JWK) return { pub: env.VAPID_PUBLIC, jwk: JSON.parse(env.VAPID_PRIVATE_JWK) };
  const row = await env.DB.prepare("SELECT v FROM kv WHERE k = 'vapid'").first();
  if (row) { try { const k = JSON.parse(row.v); if (k.pub && k.jwk) return k; } catch { /* regenerate */ } }
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const k = { pub: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)), jwk: await crypto.subtle.exportKey('jwk', kp.privateKey) };
  await env.DB.prepare("INSERT OR IGNORE INTO kv (k, v, rev) VALUES ('vapid', ?, 0)").bind(JSON.stringify(k)).run();
  const again = await env.DB.prepare("SELECT v FROM kv WHERE k = 'vapid'").first(); return again ? JSON.parse(again.v) : k; // two requests racing: both use the stored one
}
async function vapidAuth(endpoint, keys) {
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))), body = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT })));
  const key = await crypto.subtle.importKey('jwk', keys.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head + '.' + body));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${keys.pub}`;
}
const hkdf = async (ikm, salt, info, len) => crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8);
/** RFC 8291: encrypts `data` for one subscription (p256dh = its public key, auth = its secret, both base64url). Returns the request body. `eph` / `salt` are only passed by tests. */
export async function encryptPayload(data, p256dh, auth, { eph, salt } = {}) {
  const ua = unb64u(p256dh), authSecret = unb64u(auth);
  eph ||= await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  salt ||= crypto.getRandomValues(new Uint8Array(16));
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const ikm = new Uint8Array(await hkdf(secret, authSecret, cat(enc.encode('WebPush: info\0'), ua, asPub), 32));
  const cek = await hkdf(ikm, salt, enc.encode('Content-Encoding: aes128gcm\0'), 16), nonce = new Uint8Array(await hkdf(ikm, salt, enc.encode('Content-Encoding: nonce\0'), 12));
  const plain = cat(enc.encode(data), new Uint8Array([2])); // 0x02 = last (only) record
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), plain));
  return cat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([asPub.length]), asPub, ct);
}
/** Sends one notification to one subscription. Returns the HTTP status (404 / 410 = the subscription is gone). */
export async function pushSend(env, sub, payload, keys) {
  keys ||= await vapidKeys(env);
  const body = await encryptPayload(JSON.stringify(payload), sub.p256dh, sub.auth);
  const r = await fetch(sub.endpoint, { method: 'POST', headers: { Authorization: await vapidAuth(sub.endpoint, keys), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' }, body });
  return r.status;
}
/** Sends to every device of the given users; gone subscriptions are removed. `payload` = { title, body, tab, tag, badge }. */
export async function notifyUids(env, ws, uids, payload) {
  uids = [...new Set(uids)].filter(Boolean); if (!uids.length) return 0;
  const { results } = await env.DB.prepare(`SELECT id, uid, endpoint, p256dh, auth FROM push_subs WHERE ws = ? AND uid IN (${uids.map(() => '?').join(',')})`).bind(ws, ...uids).all();
  if (!results.length) return 0; const keys = await vapidKeys(env); let n = 0;
  for (const s of results) { try { const st = await pushSend(env, s, payload, keys); if (st === 404 || st === 410) await env.DB.prepare('DELETE FROM push_subs WHERE id = ?').bind(s.id).run(); else if (st < 300) n++; } catch (e) { console.error('push', e); } }
  return n;
}
/** /api/isales/push/*: the device asks for the public key, registers / removes its subscription, or asks for a test notification. */
export async function pushApi(req, env, actor, path, ws) {
  const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'content-type': 'application/json' } });
  if (path === 'push/key' && req.method === 'GET') return json({ key: (await vapidKeys(env)).pub });
  if (req.method !== 'POST') return json({ err: 'notFound' }, 404);
  const b = await req.json().catch(() => ({}));
  if (path === 'push/subscribe') {
    const e = String(b.endpoint || ''), p = String(b.keys?.p256dh || ''), a = String(b.keys?.auth || '');
    if (!/^https:\/\//.test(e) || e.length > 600 || !p || !a) return json({ err: 'badField' }, 400);
    await env.DB.prepare('INSERT INTO push_subs (id, uid, ws, endpoint, p256dh, auth, ua, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET uid = excluded.uid, ws = excluded.ws, p256dh = excluded.p256dh, auth = excluded.auth, ua = excluded.ua')
      .bind('p' + b64u(crypto.getRandomValues(new Uint8Array(9))), actor.id, ws, e, p, a, String(req.headers.get('user-agent') || '').slice(0, 160), Date.now()).run();
    return json({ ok: true });
  }
  if (path === 'push/unsubscribe') { await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ? AND uid = ?').bind(String(b.endpoint || ''), actor.id).run(); return json({ ok: true }); }
  if (path === 'push/test') { const n = await notifyUids(env, ws, [actor.id], { title: 'iSALES', body: 'الإشعارات تعمل على هذا الجهاز ✓', tab: 'clients', tag: 'test' }); return json({ ok: true, sent: n }); }
  return json({ err: 'notFound' }, 404);
}
/** Hour of the day (0-23) in Cairo for a timestamp; follows Egypt's daylight saving time by itself (UTC+2 in winter, UTC+3 in summer). */
export const cairoHour = ts => +new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hourCycle: 'h23' }).format(new Date(ts));
/** The hours (Cairo time) at which overdue reminders are sent; the cron runs at every UTC hour that can be one of them (winter and summer) and the rest are skipped by cairoHour. */
export const PUSH_HOURS = [8, 13];
/** Twice a day (08:00 and 13:00 Cairo): one notification for each NEW overdue follow-up / task of a subscribed employee (never the same item twice), a daily summary at `summaryHour` (Cairo), and the app-icon badge number. */
export async function pushCron(env, hourCairo, summaryHour = 8) {
  const { results: subs } = await env.DB.prepare("SELECT DISTINCT uid FROM push_subs WHERE ws = 'r'").all(); if (!subs.length) return;
  const uids = subs.map(s => s.uid), inList = uids.map(() => '?').join(','), now = Date.now();
  const fu = (await env.DB.prepare(`SELECT id, uid, name, phone, follow FROM clients WHERE ws = 'r' AND follow IS NOT NULL AND follow < ? AND status NOT IN ('sold','notint') AND uid IN (${inList})`).bind(now, ...uids).all()).results;
  const tk = (await env.DB.prepare(`SELECT id, uid, title, due FROM tasks WHERE ws = 'r' AND done = 0 AND due < ? AND uid IN (${inList})`).bind(now, ...uids).all()).results;
  const mv = (await env.DB.prepare(`SELECT uid, COUNT(*) n FROM clients WHERE ws = 'r' AND seen = 0 AND uid IN (${inList}) GROUP BY uid`).bind(...uids).all()).results;
  const movedN = new Map(mv.map(r => [r.uid, r.n]));
  const day = new Date(now).toISOString().slice(0, 10);
  for (const uid of uids) {
    const f = fu.filter(x => x.uid === uid), t = tk.filter(x => x.uid === uid), badge = f.length + t.length + (movedN.get(uid) || 0);
    const items = [...f.map(x => ({ k: `fu:${x.id}:${x.follow}`, body: `متابعة متأخرة: ${x.name || x.phone || '—'}`, tab: 'clients' })), ...t.map(x => ({ k: `tk:${x.id}:${x.due}`, body: `مهمة متأخرة: ${x.title}`, tab: 'tasks' }))];
    const sent = new Set((await env.DB.prepare('SELECT k FROM push_sent WHERE uid = ?').bind(uid).all()).results.map(r => r.k));
    const fresh = items.filter(x => !sent.has(x.k)), mark = xs => env.DB.batch(xs.map(x => env.DB.prepare('INSERT OR IGNORE INTO push_sent (uid, k, at) VALUES (?, ?, ?)').bind(uid, x.k, now)));
    if (fresh.length) {
      if (fresh.length <= 5) for (const x of fresh) await notifyUids(env, 'r', [uid], { title: 'iSALES', body: x.body, tab: x.tab, tag: x.k, badge });
      else await notifyUids(env, 'r', [uid], { title: 'iSALES', body: `${fresh.length} عناصر متأخرة جديدة تحتاج إلى متابعتك`, tab: 'clients', tag: 'overdue', badge });
      await mark(fresh);
    }
    if (hourCairo === summaryHour && badge > 0 && !sent.has('sum:' + day)) {
      await notifyUids(env, 'r', [uid], { title: 'iSALES', body: `ملخص اليوم: ${f.length} متابعة متأخرة، ${t.length} مهمة متأخرة${movedN.get(uid) ? `، ${movedN.get(uid)} عميل منقول إليك` : ''}`, tab: f.length ? 'clients' : 'tasks', tag: 'summary', badge });
      await mark([{ k: 'sum:' + day }]);
    }
  }
  await env.DB.prepare('DELETE FROM push_sent WHERE at < ?').bind(now - 30 * 864e5).run();
}
