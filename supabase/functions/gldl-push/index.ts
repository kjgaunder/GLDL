// GLDL phone alerts sender — a Supabase Edge Function named "gldl-push".
//
// The database collects alerts (announcements, GLDL LIVE lead changes, the weekly picks reminder) in its outbox and
// asks this function to send them. The function signs each alert with the league's private alert key and sends it
// to each phone's browser push service (Google, Apple, Mozilla or Microsoft), the standard Web Push way.
//
// Secrets it needs (Supabase → Edge Functions → Secrets), made in the Official panel → Phone alerts:
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto: address) and GLDL_PUSH_KEY (shared with the database).
// The private key lives only here. Nothing in this file is secret, and it needs no other files or libraries.

const enc = new TextEncoder();
const b64u = {
  encode(bytes: Uint8Array): string {
    let s = '';
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  decode(text: string): Uint8Array {
    const t = text.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  },
};
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
};
const subtle = crypto.subtle;
/** A plain ArrayBuffer copy of some bytes (what Web Crypto and fetch accept under every TypeScript version). */
const buf = (u: Uint8Array): ArrayBuffer => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
// deno-lint-ignore no-explicit-any
const G = globalThis as any;
const env = (name: string): string | undefined => G.Deno?.env?.get(name) ?? G.process?.env?.[name];

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number) {
  const key = await subtle.importKey('raw', buf(ikm), 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: buf(salt), info: buf(info) }, key, bytes * 8));
}

/** The Authorization header that proves the alert comes from GLDL (RFC 8292, "VAPID"). */
export async function vapidAuth(endpoint: string, subject: string, publicKey: string, privateKey: string, now = Date.now()) {
  const pub = b64u.decode(publicKey);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('VAPID_PUBLIC_KEY should be the 65-byte public key from the Official panel');
  const jwk = { kty: 'EC', crv: 'P-256', d: privateKey, x: b64u.encode(pub.slice(1, 33)), y: b64u.encode(pub.slice(33, 65)), ext: true };
  const key = await subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const head = b64u.encode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u.encode(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })));
  const sig = new Uint8Array(await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, buf(enc.encode(`${head}.${body}`))));
  return `vapid t=${head}.${body}.${b64u.encode(sig)}, k=${publicKey}`;
}

/** Encrypt an alert for one device (RFC 8291, "aes128gcm"), so only that browser can read it. */
export async function encrypt(p256dh: string, auth: string, plain: Uint8Array) {
  const uaPublic = b64u.decode(p256dh), authSecret = b64u.decode(auth);
  const mine = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const asPublic = new Uint8Array(await subtle.exportKey('raw', mine.publicKey));
  const theirs = await subtle.importKey('raw', buf(uaPublic), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: theirs }, mine.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await subtle.importKey('raw', buf(cek), 'AES-GCM', false, ['encrypt']);
  const sealed = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv: buf(nonce) }, aes, buf(concat(plain, new Uint8Array([2])))));
  const rs = new Uint8Array([0, 0, 16, 0]); // record size 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, sealed);
}

interface Target { endpoint: string; p256dh: string; auth: string }
interface Message { id: number; kind: string; title: string; body: string; url: string | null; targets: Target[] }
interface Keys { publicKey: string; privateKey: string; subject: string }

export async function sendOne(t: Target, m: Message, keys: Keys, fetcher: typeof fetch = fetch) {
  const payload = enc.encode(JSON.stringify({ title: m.title, body: m.body, url: m.url ?? '/', tag: `gldl-${m.kind}`, kind: m.kind }));
  const res = await fetcher(t.endpoint, {
    method: 'POST',
    headers: {
      Authorization: await vapidAuth(t.endpoint, keys.subject, keys.publicKey, keys.privateKey),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: m.kind === 'matchup' ? '1800' : '86400', // a lead change is old news after half an hour
      Urgency: m.kind === 'matchup' ? 'high' : 'normal',
    },
    body: buf(await encrypt(t.p256dh, t.auth, payload)),
  });
  try { await res.arrayBuffer(); } catch { /* body not needed */ }
  return res.status;
}

async function rpc(fn: string, args: Record<string, unknown>) {
  const url = env('SUPABASE_URL');
  let key: string | undefined;
  try { key = (JSON.parse(env('SUPABASE_SECRET_KEYS') ?? '{}') as Record<string, string>).default; } catch { /* older project */ }
  key ??= env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('This function can’t find its project’s server key');
  const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`; // the older service_role key is a JWT
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(args) });
  if (!res.ok) throw new Error(`${fn}: ${res.status} ${await res.text()}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

export async function handle(req: Request): Promise<Response> {
  const shared = env('GLDL_PUSH_KEY');
  if (!shared || req.headers.get('x-gldl-key') !== shared) return new Response('Not allowed', { status: 401 });
  const keys = { publicKey: env('VAPID_PUBLIC_KEY') ?? '', privateKey: env('VAPID_PRIVATE_KEY') ?? '', subject: env('VAPID_SUBJECT') ?? '' };
  if (!keys.publicKey || !keys.privateKey || !/^(mailto:|https:)/.test(keys.subject)) return new Response('Alert keys are missing', { status: 500 });
  let total = 0;
  for (let round = 0; round < 5; round++) { // up to 200 messages a call; the rest wait for the next one
    const batch = (await rpc('claim_push_batch', {})) as Message[];
    if (!batch?.length) break;
    const messages: { id: number; sent: number; failed: number }[] = [];
    const devices: { endpoint: string; status: number }[] = [];
    for (const m of batch) {
      const results = await Promise.all(m.targets.map((t) => sendOne(t, m, keys).catch(() => 0)));
      results.forEach((status, i) => devices.push({ endpoint: m.targets[i].endpoint, status }));
      messages.push({ id: m.id, sent: results.filter((s) => s >= 200 && s < 300).length, failed: results.filter((s) => s < 200 || s >= 300).length });
      total += m.targets.length;
    }
    await rpc('push_report', { p_messages: messages, p_devices: devices });
  }
  return Response.json({ ok: true, sent: total });
}

if (G.Deno?.serve) G.Deno.serve(handle);
