import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-event-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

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
  } as JsonWebKey;
}

async function makeJwt(aud: string, subject: string, publicKey: string, privateKey: string) {
  const header = { typ: "JWT", alg: "ES256" };
  const now = Math.floor(Date.now() / 1000);
  const payload = { aud, exp: now + 12 * 60 * 60, sub: subject };
  const encodedHeader = toBase64Url(textToBytes(JSON.stringify(header)));
  const encodedPayload = toBase64Url(textToBytes(JSON.stringify(payload)));
  const unsigned = `${encodedHeader}.${encodedPayload}`;
  const key = await crypto.subtle.importKey("jwk", vapidJwk(publicKey, privateKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, textToBytes(unsigned));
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

function isRealInsert(payload: any) {
  const type = String(payload?.type || "").toUpperCase();
  const table = String(payload?.table || "");
  const schema = String(payload?.schema || "public");
  return type === "INSERT" && table === "orders" && schema === "public" && payload?.record && typeof payload.record === "object";
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? Deno.env.get("PROJECT_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? Deno.env.get("SERVICE_ROLE_KEY") ?? "";
  const webhookSecret = Deno.env.get("ORDER_PUSH_WEBHOOK_SECRET") ?? "";
  const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
  const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
  const vapidSubject = Deno.env.get("VAPID_SUBJECT") ?? "https://kinupkshop.vercel.app";

  if (!supabaseUrl || !serviceRoleKey) return json({ error: "Missing Supabase server configuration." }, 500);
  if (!vapidPublicKey || !vapidPrivateKey) {
    return json({ error: "Missing VAPID keys. Set VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY." }, 500);
  }

  const requestSecret = request.headers.get("x-kinu-webhook-secret") || new URL(request.url).searchParams.get("secret") || "";
  if (!webhookSecret || requestSecret !== webhookSecret) {
    return json({ error: "Unauthorized webhook." }, 401);
  }

  let payload: any;
  try {
    payload = await request.json();
  } catch (_error) {
    return json({ error: "Invalid JSON body." }, 400);
  }

  if (!isRealInsert(payload)) {
    return json({ ok: true, ignored: true, reason: "Not an orders INSERT event." });
  }

  const record = payload.record;
  const orderId = String(record.order_id || "").trim();
  if (!orderId) return json({ error: "Missing order_id." }, 400);

  const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });

  // Idempotency: only first accepted delivery row wins.
  const { data: deliveryRow, error: deliveryError } = await supabase
    .from("notification_deliveries")
    .insert({ order_id: orderId, event_type: "new_order", status: "processing", detail: { source: "db_webhook" } })
    .select("id")
    .maybeSingle();

  if (deliveryError) {
    const message = String(deliveryError.message || "");
    const duplicate = String(deliveryError.code || "") === "23505" || /duplicate|unique/i.test(message);
    if (duplicate) return json({ ok: true, duplicate: true, orderId });
    return json({ error: "Could not create delivery log: " + message }, 500);
  }

  const { data: subscriptions, error: subError } = await supabase
    .from("push_subscriptions")
    .select("endpoint,p256dh,auth")
    .eq("enabled", true);
  if (subError) {
    await supabase.from("notification_deliveries").update({ status: "failed", detail: { error: subError.message } }).eq("id", deliveryRow?.id);
    return json({ error: subError.message }, 500);
  }

  const targets = (subscriptions || []) as Array<{ endpoint: string; p256dh: string; auth: string }>;
  if (!targets.length) {
    await supabase.from("notification_deliveries").update({ status: "no_subscribers", recipient_count: 0, detail: { orderId } }).eq("id", deliveryRow?.id);
    return json({ ok: true, orderId, sent: 0, reason: "No subscribers" });
  }

  const notificationPayload = {
    title: "NEW ORDER RECEIVED!",
    body: "You have received a new order on KINU.",
    url: "/pages/admin.html",
    tag: `kinu-order-${orderId}`,
    orderId,
    timestamp: Date.now(),
    type: "new-order",
    silent: false
  };

  let successCount = 0;
  let failureCount = 0;
  const failures: Array<Record<string, unknown>> = [];
  for (const subscription of targets) {
    try {
      const result = await sendWebPush(subscription, notificationPayload, { VAPID_PUBLIC_KEY: vapidPublicKey, VAPID_PRIVATE_KEY: vapidPrivateKey, VAPID_SUBJECT: vapidSubject });
      if (result.ok) {
        successCount += 1;
        await supabase.from("push_subscriptions").update({ last_seen_at: new Date().toISOString(), last_error: "" }).eq("endpoint", subscription.endpoint);
      } else {
        failureCount += 1;
        failures.push({ endpoint: subscription.endpoint, status: result.status, body: result.text.slice(0, 200) });
        if (result.status === 404 || result.status === 410) {
          await supabase.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
        } else {
          await supabase.from("push_subscriptions").update({ last_error: `HTTP ${result.status}: ${result.text.slice(0, 120)}` }).eq("endpoint", subscription.endpoint);
        }
      }
    } catch (error) {
      failureCount += 1;
      failures.push({ endpoint: subscription.endpoint, status: 0, body: String((error as Error).message || error).slice(0, 200) });
      await supabase.from("push_subscriptions").update({ last_error: String((error as Error).message || error).slice(0, 180) }).eq("endpoint", subscription.endpoint);
    }
  }

  await supabase.from("notification_deliveries").update({
    status: successCount > 0 ? "sent" : "failed",
    recipient_count: targets.length,
    success_count: successCount,
    failure_count: failureCount,
    detail: { orderId, failures: failures.slice(0, 20) }
  }).eq("id", deliveryRow?.id);

  return json({ ok: successCount > 0, orderId, recipientCount: targets.length, successCount, failureCount });
});
