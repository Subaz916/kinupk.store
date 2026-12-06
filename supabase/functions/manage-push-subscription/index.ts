import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-kinu-admin-password",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

type Action = "status" | "subscribe" | "unsubscribe" | "test";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
}

function textToBytes(value: string) {
  return new TextEncoder().encode(value);
}

function toBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4 || 4)) % 4);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function sha256Hex(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", textToBytes("kinu-admin-salt:" + value));
  return Array.from(new Uint8Array(hash)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i += 1) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}

function concatBytes(...parts: Uint8Array[]) {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function equalBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}

function vapidJwk(publicKey: string, privateKey: string) {
  const publicBytes = fromBase64Url(publicKey);
  if (publicBytes.length !== 65 || publicBytes[0] !== 4) {
    throw new Error("VAPID_PUBLIC_KEY must be an uncompressed P-256 public key.");
  }
  return {
    kty: "EC",
    crv: "P-256",
    x: toBase64Url(publicBytes.slice(1, 33)),
    y: toBase64Url(publicBytes.slice(33, 65)),
    d: privateKey
  };
}

async function makeJwt(aud: string, subject: string, publicKey: string, privateKey: string) {
  const header = { typ: "JWT", alg: "ES256" };
  const now = Math.floor(Date.now() / 1000);
  const payload = { aud, exp: now + 12 * 60 * 60, sub: subject };
  const encodedHeader = toBase64Url(textToBytes(JSON.stringify(header)));
  const encodedPayload = toBase64Url(textToBytes(JSON.stringify(payload)));
  const unsigned = `${encodedHeader}.${encodedPayload}`;
  const key = await crypto.subtle.importKey(
    "jwk",
    vapidJwk(publicKey, privateKey),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    textToBytes(unsigned)
  );
  return `${unsigned}.${toBase64Url(new Uint8Array(signature))}`;
}

async function makeVapidHeaders(endpoint: string, subject: string, vapidPublicKey: string, vapidPrivateKey: string) {
  const url = new URL(endpoint);
  const aud = `${url.protocol}//${url.host}`;
  const jwt = await makeJwt(aud, subject, vapidPublicKey, vapidPrivateKey);
  return {
    Authorization: `vapid t=${jwt}, k=${vapidPublicKey}`,
    "Crypto-Key": `p256ecdsa=${vapidPublicKey}`
  };
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number) {
  const key = await crypto.subtle.importKey("raw", salt, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const prk = new Uint8Array(await crypto.subtle.sign("HMAC", key, ikm));
  const prkKey = await crypto.subtle.importKey("raw", prk, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  let t = new Uint8Array();
  let okm = new Uint8Array();
  let counter = 1;
  while (okm.length < length) {
    t = new Uint8Array(await crypto.subtle.sign("HMAC", prkKey, concatBytes(t, info, new Uint8Array([counter]))));
    okm = concatBytes(okm, t);
    counter += 1;
  }
  return okm.slice(0, length);
}

async function encryptPushPayload(payload: string, p256dh: string, auth: string) {
  const clientPublic = fromBase64Url(p256dh);
  const clientAuth = fromBase64Url(auth);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const serverKeys = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const serverPublicRaw = new Uint8Array(await crypto.subtle.exportKey("raw", serverKeys.publicKey));
  const clientKey = await crypto.subtle.importKey("raw", clientPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const sharedSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: clientKey }, serverKeys.privateKey, 256));
  const authInfo = concatBytes(textToBytes("WebPush: info\0"), clientPublic, serverPublicRaw);
  const prk = await hkdf(clientAuth, sharedSecret, authInfo, 32);
  const contentEncryptionKeyInfo = textToBytes("Content-Encoding: aes128gcm\0");
  const nonceInfo = textToBytes("Content-Encoding: nonce\0");
  const cek = await hkdf(salt, prk, contentEncryptionKeyInfo, 16);
  const nonce = await hkdf(salt, prk, nonceInfo, 12);
  const body = textToBytes(payload);
  const padded = concatBytes(body, new Uint8Array([2]));
  const key = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, padded));
  const recordSize = new Uint8Array(4);
  new DataView(recordSize.buffer).setUint32(0, 4096);
  const header = concatBytes(salt, recordSize, new Uint8Array([serverPublicRaw.length]), serverPublicRaw);
  return { body: concatBytes(header, encrypted), contentEncoding: "aes128gcm" };
}

async function sendWebPush(subscription: { endpoint: string; p256dh: string; auth: string }, payload: unknown, env: Record<string, string>) {
  const vapidPublicKey = env.VAPID_PUBLIC_KEY;
  const vapidPrivateKey = env.VAPID_PRIVATE_KEY;
  const vapidSubject = env.VAPID_SUBJECT || "https://kinupkshop.vercel.app";
  if (!vapidPublicKey || !vapidPrivateKey) throw new Error("Missing VAPID keys");
  const body = JSON.stringify(payload);
  const encrypted = await encryptPushPayload(body, subscription.p256dh, subscription.auth);
  const vapidHeaders = await makeVapidHeaders(subscription.endpoint, vapidSubject, vapidPublicKey, vapidPrivateKey);
  const response = await fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      ...vapidHeaders,
      TTL: "2419200",
      Urgency: "high",
      "Content-Type": "application/octet-stream",
      "Content-Encoding": encrypted.contentEncoding
    },
    body: encrypted.body
  });
  return { ok: response.ok, status: response.status, text: await response.text().catch(() => "") };
}

async function verifyAdminPassword(request: Request, supabase: ReturnType<typeof createClient>) {
  const password = request.headers.get("x-kinu-admin-password") || "";
  if (!password) return { ok: false, status: 401, error: "Admin password required." };
  const providedHash = await sha256Hex(password);
  const { data, error } = await supabase.from("store_state").select("data").eq("id", "current").maybeSingle();
  if (error) return { ok: false, status: 500, error: "Could not read admin state." };
  const savedHash = data?.data?.adminPasswordHash;
  if (typeof savedHash !== "string" || !savedHash) {
    return { ok: false, status: 403, error: "Admin password hash not found in store_state. Save admin password once in admin panel." };
  }
  if (!constantTimeEqual(savedHash, providedHash)) {
    return { ok: false, status: 401, error: "Invalid admin password." };
  }
  return { ok: true, status: 200 };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? Deno.env.get("PROJECT_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SERVICE_ROLE_KEY") ?? "";
  const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
  const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
  const vapidSubject = Deno.env.get("VAPID_SUBJECT") ?? "https://kinupkshop.vercel.app";
  if (!supabaseUrl || !serviceRoleKey) return json({ error: "Missing Supabase server configuration." }, 500);

  const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
  const auth = await verifyAdminPassword(request, supabase);
  if (!auth.ok) return json({ error: auth.error }, auth.status);

  let body: { action?: Action; subscription?: any; device?: any; endpoint?: string; reason?: string };
  try {
    body = await request.json();
  } catch (_error) {
    return json({ error: "Invalid JSON body." }, 400);
  }

  const action = body.action;
  if (action === "status") {
    const endpoint = String(body.endpoint || body.subscription?.endpoint || "");
    let query = supabase.from("push_subscriptions").select("endpoint, enabled, updated_at, device_label, platform, last_error, last_seen_at").eq("enabled", true).order("updated_at", { ascending: false }).limit(20);
    const { data, error } = endpoint
      ? await supabase.from("push_subscriptions").select("endpoint, enabled, updated_at, device_label, platform, last_error, last_seen_at").eq("endpoint", endpoint).maybeSingle()
      : await query;
    if (error) return json({ error: error.message }, 500);
    const subscriptions = Array.isArray(data) ? data : (data ? [data] : []);
    const current = endpoint ? subscriptions.find((row) => row.endpoint === endpoint) || null : null;
    return json({
      ok: true,
      vapidPublicKey,
      vapidConfigured: Boolean(vapidPublicKey && vapidPrivateKey),
      registeredCount: subscriptions.length,
      current,
      subscriptions
    });
  }

  if (action === "subscribe") {
    const sub = body.subscription;
    const endpoint = String(sub?.endpoint || "");
    const p256dh = String(sub?.keys?.p256dh || "");
    const authKey = String(sub?.keys?.auth || "");
    if (!endpoint || !p256dh || !authKey) return json({ error: "Invalid push subscription." }, 400);

    const row = {
      endpoint,
      p256dh,
      auth: authKey,
      expiration_time: sub?.expirationTime ? new Date(sub.expirationTime).toISOString() : null,
      subscription: sub,
      device_label: String(body.device?.label || "").slice(0, 120),
      user_agent: String(body.device?.userAgent || "").slice(0, 500),
      platform: String(body.device?.platform || "").slice(0, 120),
      enabled: true,
      permission: String(body.device?.permission || "granted").slice(0, 40),
      last_seen_at: new Date().toISOString(),
      last_error: ""
    };
    const { error } = await supabase.from("push_subscriptions").upsert(row, { onConflict: "endpoint" });
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true, message: "Subscription saved." });
  }

  if (action === "unsubscribe") {
    const endpoint = String(body.endpoint || body.subscription?.endpoint || "");
    if (!endpoint) return json({ error: "Missing subscription endpoint." }, 400);
    const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true, message: "Subscription removed." });
  }

  if (action === "test") {
    if (!vapidPublicKey || !vapidPrivateKey) return json({ error: "VAPID keys are not configured in Supabase secrets." }, 500);
    const endpoint = String(body.endpoint || body.subscription?.endpoint || "");
    let query = supabase.from("push_subscriptions").select("endpoint,p256dh,auth").eq("enabled", true);
    if (endpoint) query = query.eq("endpoint", endpoint);
    const { data, error } = await query.limit(10);
    if (error) return json({ error: error.message }, 500);
    const subscriptions = (data || []) as Array<{ endpoint: string; p256dh: string; auth: string }>;
    if (!subscriptions.length) return json({ error: "No registered push subscription found." }, 404);

    const payload = {
      title: "NEW ORDER RECEIVED!",
      body: "Test notification from KINU Admin.",
      url: "/pages/admin.html",
      tag: "kinu-test-" + Date.now(),
      timestamp: Date.now(),
      type: "test",
      orderId: "TEST"
    };

    let successCount = 0;
    const failures: Array<{ endpoint: string; status: number; body: string }> = [];
    for (const subscription of subscriptions) {
      try {
        const result = await sendWebPush(subscription, payload, { VAPID_PUBLIC_KEY: vapidPublicKey, VAPID_PRIVATE_KEY: vapidPrivateKey, VAPID_SUBJECT: vapidSubject });
        if (result.ok) {
          successCount += 1;
          await supabase.from("push_subscriptions").update({ last_seen_at: new Date().toISOString(), last_error: "" }).eq("endpoint", subscription.endpoint);
        } else {
          failures.push({ endpoint: subscription.endpoint, status: result.status, body: result.text.slice(0, 200) });
          if (result.status === 404 || result.status === 410) {
            await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
          } else {
            await supabase.from("push_subscriptions").update({ last_error: `HTTP ${result.status}` }).eq("endpoint", subscription.endpoint);
          }
        }
      } catch (sendError) {
        failures.push({ endpoint: subscription.endpoint, status: 0, body: String((sendError as Error).message || sendError).slice(0, 200) });
      }
    }
    return json({ ok: successCount > 0, successCount, failureCount: failures.length, failures });
  }

  return json({ error: "Unsupported action." }, 400);
});
