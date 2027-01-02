import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptPayload, pushSend, cairoHour, PUSH_HOURS } from '../worker/push.js';

const b64u = buf => Buffer.from(buf).toString('base64url'), unb = s => new Uint8Array(Buffer.from(s, 'base64url'));
const cat = (...xs) => Buffer.concat(xs.map(x => Buffer.from(x)));
const enc = new TextEncoder();
const hkdf = async (ikm, salt, info, len) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8));

/** The receiving side of RFC 8291, written separately from the sender: decrypts what encryptPayload produced. */
async function decrypt(body, uaPriv, uaPubRaw, auth) {
  const salt = body.slice(0, 16), rs = new DataView(body.buffer, body.byteOffset + 16, 4).getUint32(0), idlen = body[20], asPub = body.slice(21, 21 + idlen), ct = body.slice(21 + idlen);
  assert.equal(rs, 4096); assert.equal(idlen, 65);
  const asKey = await crypto.subtle.importKey('raw', asPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: asKey }, uaPriv, 256));
  const ikm = await hkdf(secret, auth, cat(enc.encode('WebPush: info\0'), uaPubRaw, asPub), 32);
  const cek = await hkdf(ikm, salt, enc.encode('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(ikm, salt, enc.encode('Content-Encoding: nonce\0'), 12);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']), ct));
  assert.equal(plain[plain.length - 1], 2); return new TextDecoder().decode(plain.slice(0, -1));
}
const device = async () => { const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']), pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey)), auth = crypto.getRandomValues(new Uint8Array(16)); return { kp, pub, auth }; };

test('push payload encrypts so the device can read it (Arabic text)', async () => {
  const d = await device(), msg = JSON.stringify({ title: 'iSALES', body: 'متابعة متأخرة: عميل تجريبي', tab: 'clients' });
  const body = await encryptPayload(msg, b64u(d.pub), b64u(d.auth));
  assert.equal(await decrypt(new Uint8Array(body), d.kp.privateKey, d.pub, d.auth), msg);
});
test('push is sent with a VAPID header signed by the server key', async () => {
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const keys = { pub: b64u(await crypto.subtle.exportKey('raw', kp.publicKey)), jwk: await crypto.subtle.exportKey('jwk', kp.privateKey) };
  const d = await device(); let seen = null; const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => { seen = { url, init }; return new Response(null, { status: 201 }); };
  try { const st = await pushSend({}, { endpoint: 'https://push.example.com/send/abc', p256dh: b64u(d.pub), auth: b64u(d.auth) }, { title: 'x' }, keys); assert.equal(st, 201); } finally { globalThis.fetch = real; }
  const h = seen.init.headers, m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(h.Authorization); assert.ok(m, h.Authorization);
  assert.equal(m[4], keys.pub); assert.equal(JSON.parse(Buffer.from(m[2], 'base64url')).aud, 'https://push.example.com');
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, kp.publicKey, unb(m[3]), enc.encode(m[1] + '.' + m[2])); assert.ok(ok);
  assert.equal(h['Content-Encoding'], 'aes128gcm');
});

test('reminders go out at 08:00 and 13:00 Cairo time, winter and summer', () => {
  const at = iso => cairoHour(Date.parse(iso)), sends = iso => PUSH_HOURS.includes(at(iso));
  // winter (UTC+2): 06:00 UTC = 08:00, 11:00 UTC = 13:00; the summer-only hours are skipped
  assert.ok(sends('2027-01-10T06:00:00Z') && sends('2027-01-10T11:00:00Z')); assert.ok(!sends('2027-01-10T05:00:00Z') && !sends('2027-01-10T10:00:00Z'));
  // summer (UTC+3): 05:00 UTC = 08:00, 10:00 UTC = 13:00; the winter-only hours are skipped
  assert.ok(sends('2027-07-10T05:00:00Z') && sends('2027-07-10T10:00:00Z')); assert.ok(!sends('2027-07-10T06:00:00Z') && !sends('2027-07-10T11:00:00Z'));
});
