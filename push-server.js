// Daybook reminder server: a Cloudflare Worker that sends Web Push notifications
// at your reminder times, so they arrive even when Daybook is closed.
//
// Setup (all in Safari on iPhone, free Cloudflare account):
//   1. Workers & Pages › Create › Create Worker › name it "daybook-push" › Deploy.
//   2. Edit code › replace everything with this file › Deploy.
//   3. Storage & Databases › KV › Create › name it "daybook".
//   4. Worker › Settings › Bindings › Add › KV namespace: variable name DAYBOOK, namespace "daybook".
//   5. Worker › Settings › Trigger events › Add › Cron trigger › "* * * * *" (every minute).
//   6. Paste the worker's https://….workers.dev address into Daybook › Settings › Reminders › Connect.
//
// No keys to create: the server makes its own VAPID keys on first use and keeps them in KV.
// Free-tier friendly: it reads KV once a minute and writes only when something changes.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (!env.DAYBOOK) return json({ error: 'Setup needed: add a KV namespace binding named DAYBOOK.' }, 500);
    const url = new URL(request.url);
    try {
      const keys = await getVapid(env, url.origin);
      if (url.pathname === '/' && request.method === 'GET') {
        const devices = await loadDevices(env);
        return json({ ok: true, service: 'Daybook reminder server', devices: Object.keys(devices).length });
      }
      if (url.pathname === '/vapid') return json({ publicKey: keys.publicKey });
      if (request.method !== 'POST') return json({ error: 'Not found' }, 404);

      const body = await request.json().catch(() => ({}));
      const id = typeof body.device === 'string' ? body.device.slice(0, 80) : '';
      if (!id) return json({ error: 'Missing device id' }, 400);
      const devices = await loadDevices(env);

      if (url.pathname === '/register') {
        const sub = body.subscription;
        if (!sub || typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://') || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) {
          return json({ error: 'Invalid push subscription' }, 400);
        }
        devices[id] = { subscription: sub, schedule: cleanSchedule(body.schedule), sent: {}, updated: Date.now() };
        await saveDevices(env, devices);
        return json({ ok: true });
      }
      if (!devices[id]) return json({ error: 'This device isn’t registered. Connect again in Daybook.' }, 404);

      if (url.pathname === '/sync') {
        devices[id].schedule = cleanSchedule(body.schedule);
        devices[id].updated = Date.now();
        await saveDevices(env, devices);
        return json({ ok: true });
      }
      if (url.pathname === '/test') {
        const res = await sendPush(keys, devices[id].subscription, {
          title: 'Daybook test', body: 'Reminders are working, even with Daybook closed.', tab: 'home', tag: 'daybook-test',
        });
        if (res.status === 404 || res.status === 410) {
          delete devices[id];
          await saveDevices(env, devices);
          return json({ error: 'This iPhone’s subscription expired. Connect again in Daybook.' }, 410);
        }
        if (!res.ok) return json({ error: 'Apple’s push service said ' + res.status + ': ' + (await res.text()).slice(0, 200) }, 502);
        return json({ ok: true });
      }
      if (url.pathname === '/unregister') {
        delete devices[id];
        await saveDevices(env, devices);
        return json({ ok: true });
      }
      return json({ error: 'Not found' }, 404);
    } catch (e) {
      return json({ error: String((e && e.message) || e) }, 500);
    }
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(runMinute(env, event.scheduledTime || Date.now()));
  },

  // Used by Daybook's automated tests only.
  _test: { dueNow: (d, ms) => dueNow(d, ms), encryptPayload: (...a) => encryptPayload(...a), runMinute: (e, ms) => runMinute(e, ms) },
};

// ---------- schedule ----------

function cleanSchedule(s) {
  s = s || {};
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const daily = Array.isArray(s.daily) ? s.daily.slice(0, 60) : [];
  const once = Array.isArray(s.once) ? s.once.slice(0, 30) : [];
  return {
    tz: str(s.tz, 64) || 'UTC',
    date: str(s.date, 10),
    skip: Array.isArray(s.skip) ? s.skip.map((x) => str(x, 64)).slice(0, 100) : [],
    daily: daily.map((r) => ({ id: str(r.id, 64), time: str(r.time, 5), title: str(r.title, 80), body: str(r.body, 160), tab: str(r.tab, 10) }))
      .filter((r) => /^\d\d:\d\d$/.test(r.time)),
    once: once.map((o) => ({ id: str(o.id, 64), at: Number(o.at) || 0, title: str(o.title, 80), body: str(o.body, 160), tab: str(o.tab, 10) })),
  };
}

function localParts(ms, tz) {
  let parts;
  try {
    parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(ms));
  } catch (e) {
    return localParts(ms, 'UTC');
  }
  const get = (t) => (parts.find((p) => p.type === t) || {}).value;
  const hour = get('hour') === '24' ? '00' : get('hour');
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${hour}:${get('minute')}` };
}

/** What should fire for one device at this minute. Exported for testing. */
function dueNow(device, ms) {
  const s = device.schedule || {};
  const { date, time } = localParts(ms, s.tz || 'UTC');
  const skipped = s.date === date ? new Set(s.skip || []) : new Set();
  const out = (s.daily || []).filter((r) => r.time === time && !skipped.has(r.id))
    .map((r) => ({ title: r.title || 'Daybook', body: r.body || '', tab: r.tab || 'home', tag: r.id }));
  const sent = device.sent || {};
  for (const o of s.once || []) {
    if (o.at > ms - 60000 && o.at <= ms + 59000 && !sent[o.id]) out.push({ title: o.title, body: o.body, tab: o.tab || 'tasks', tag: o.id, onceId: o.id });
  }
  return out;
}

async function runMinute(env, ms) {
  const keys = await getVapid(env, null);
  if (!keys) return;
  const devices = await loadDevices(env);
  let changed = false;
  for (const [id, device] of Object.entries(devices)) {
    for (const note of dueNow(device, ms)) {
      try {
        const res = await sendPush(keys, device.subscription, note);
        if (res.status === 404 || res.status === 410) { delete devices[id]; changed = true; break; }
        if (note.onceId) { device.sent = device.sent || {}; device.sent[note.onceId] = ms; changed = true; }
      } catch (e) { /* try again next minute for once-reminders; daily ones simply move on */ }
    }
    if (devices[id] && device.sent) {
      for (const k of Object.keys(device.sent)) if (device.sent[k] < ms - 3 * 864e5) { delete device.sent[k]; changed = true; }
    }
  }
  if (changed) await saveDevices(env, devices);
}

async function loadDevices(env) { return (await env.DAYBOOK.get('devices', 'json')) || {}; }
async function saveDevices(env, d) { await env.DAYBOOK.put('devices', JSON.stringify(d)); }

// ---------- VAPID keys (generated once, stored in KV) ----------

async function getVapid(env, origin) {
  let rec = await env.DAYBOOK.get('vapid', 'json');
  if (!rec) {
    if (!origin) return null;
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
    const pub = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
    rec = { publicKey: b64u(pub), jwk: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }, subject: origin };
    await env.DAYBOOK.put('vapid', JSON.stringify(rec));
  }
  return rec;
}

async function vapidJWT(keys, audience) {
  const header = b64u(enc(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(enc(JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: keys.subject || 'mailto:daybook@example.com' })));
  const key = await crypto.subtle.importKey('jwk', { ...keys.jwk, ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc(header + '.' + claims)));
  return header + '.' + claims + '.' + b64u(sig);
}

// ---------- Web Push (RFC 8030 / 8291 aes128gcm / 8292 VAPID) ----------

async function sendPush(keys, sub, payload) {
  const endpoint = new URL(sub.endpoint);
  const jwt = await vapidJWT(keys, endpoint.origin);
  const body = await encryptPayload(sub.keys.p256dh, sub.keys.auth, enc(JSON.stringify(payload)));
  return fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      TTL: '3600',
      Urgency: 'high',
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      Authorization: `vapid t=${jwt}, k=${keys.publicKey}`,
    },
    body,
  });
}

async function encryptPayload(p256dh, authSecret, plaintext) {
  const uaPublic = b64uDecode(p256dh);
  const auth = b64uDecode(authSecret);
  const local = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', local.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, local.privateKey, 256));

  const prkKey = await hmac(auth, ecdhSecret);
  const keyInfo = concat(enc('WebPush: info'), [0], uaPublic, asPublic);
  const ikm = await hmac(prkKey, concat(keyInfo, [1]));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc('Content-Encoding: aes128gcm'), [0, 1]))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc('Content-Encoding: nonce'), [0, 1]))).slice(0, 12);

  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, concat(plaintext, [2])));

  const header = new Uint8Array(16 + 4 + 1 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return concat(header, cipher);
}

async function hmac(keyBytes, data) {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, data));
}
function enc(s) { return new TextEncoder().encode(s); }
function concat(...parts) {
  const arrs = parts.map((p) => (p instanceof Uint8Array ? p : new Uint8Array(p)));
  const out = new Uint8Array(arrs.reduce((n, a) => n + a.length, 0));
  let o = 0;
  for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
}
function b64u(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64uDecode(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
