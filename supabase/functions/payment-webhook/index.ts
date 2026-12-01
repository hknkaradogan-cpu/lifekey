// Activation webhook for payments made OUTSIDE the app stores (APK distributed
// directly, paid on your website via iyzico / Stripe / Shopier / PayTR ...).
// Your payment provider (or a small server of yours) must call this after a
// successful, settled payment:
//
//   POST /payment-webhook
//   Header: x-lifekey-signature: hex(HMAC_SHA256(raw body, PAYMENT_WEBHOOK_SECRET))
//   Body:   {"event":"purchased"|"renewed"|"cancelled"|"refunded","user_id":"<uid from ?uid= in the payment link>",
//            "plan":"monthly"|"annual"|"family","period_end":"2027-12-01T00:00:00Z",
//            "payment_id":"provider-id","amount":99.99,"currency":"TRY"}
//
// Requests without a valid signature are rejected; nothing here trusts the app.
import { admin, json } from '../_shared/util.ts';

async function hmacHex(secret: string, data: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
}
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const secret = Deno.env.get('PAYMENT_WEBHOOK_SECRET');
  if (!secret) return json({ error: 'not_configured' }, 503);
  const raw = await req.text();
  if (!safeEqual(await hmacHex(secret, raw), (req.headers.get('x-lifekey-signature') ?? '').toLowerCase())) return json({ error: 'bad_signature' }, 403);

  const b = JSON.parse(raw);
  if (!/^[0-9a-f-]{36}$/i.test(b.user_id ?? '') || !['monthly', 'annual', 'family'].includes(b.plan)) return json({ error: 'bad_payload' }, 400);
  const db = admin();
  const { data: user } = await db.auth.admin.getUserById(b.user_id);
  if (!user?.user) return json({ error: 'unknown_user' }, 404);

  if (!['purchased', 'renewed', 'cancelled', 'refunded'].includes(b.event) || !b.payment_id) return json({ error: 'bad_payload' }, 400);
  // Replay protection: each (payment_id, event) is processed once.
  const { error: dupErr } = await db.from('subscription_events').insert({
    user_id: b.user_id, platform: 'web', event: b.event, product_id: b.plan,
    amount_micros: typeof b.amount === 'number' ? Math.round(b.amount * 1e6) : null, currency: b.currency ?? null, raw: { payment_id: String(b.payment_id) },
  });
  if (dupErr) return json({ ok: true, duplicate: true });

  const active = b.event === 'purchased' || b.event === 'renewed';
  const end = active ? new Date(b.period_end) : new Date();
  if (active && isNaN(end.getTime())) return json({ error: 'bad_period_end' }, 400);
  await db.from('subscriptions').upsert({
    user_id: b.user_id,
    plan: b.plan,
    platform: 'web',
    status: b.event === 'cancelled' ? 'cancelled' : active ? 'active' : 'expired',
    current_period_end: b.event === 'cancelled' ? (b.period_end ?? end.toISOString()) : end.toISOString(),
    original_transaction_id: String(b.payment_id ?? ''),
    auto_renewing: b.event !== 'cancelled',
    cancelled_at: b.event === 'cancelled' ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  });
  return json({ ok: true });
});
