// Verifies a Google Play / App Store subscription purchase server-side and
// writes the user's subscription. The app never decides Premium by itself.
import { admin, cors, json, recordSubscription, userFrom, verifyApple, verifyGoogle, googleAccessToken } from '../_shared/util.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const { user } = await userFrom(req);
  if (!user) return json({ error: 'unauthorized' }, 401);
  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }
  const db = admin();
  try {
    const platform = body.platform === 'ios' ? 'ios' : 'android';
    const v = platform === 'android' ? await verifyGoogle(String(body.purchaseToken ?? '')) : await verifyApple(String(body.transactionId ?? ''));

    // Anti-fraud: the purchase must belong to this LIFEKEY account (set at checkout),
    // and a purchase token can never be moved to a different user.
    if (v.accountId && v.accountId !== user.id) return json({ error: 'account_mismatch' }, 403);
    const token = platform === 'android' ? String(body.purchaseToken) : null;
    if (token) {
      const { data: other } = await db.from('subscriptions').select('user_id').eq('purchase_token', token).neq('user_id', user.id).maybeSingle();
      if (other) return json({ error: 'token_in_use' }, 409);
    }
    if (platform === 'ios' && v.originalTransactionId) {
      const { data: other } = await db.from('subscriptions').select('user_id').eq('platform', 'ios').eq('original_transaction_id', v.originalTransactionId).neq('user_id', user.id).maybeSingle();
      if (other) return json({ error: 'token_in_use' }, 409);
    }

    await recordSubscription(db, user.id, platform, v, token, body.restore ? 'restored' : 'purchased', { productId: v.productId });

    // Google requires acknowledgement within 3 days; the client also acknowledges via finishTransaction.
    if (platform === 'android' && v.needsAck) {
      const pkg = Deno.env.get('ANDROID_PACKAGE_NAME') ?? 'com.lifekey.app';
      await fetch(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}/purchases/subscriptions/${v.productId}/tokens/${encodeURIComponent(token!)}:acknowledge`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${await googleAccessToken()}`, 'Content-Type': 'application/json' },
        body: '{}',
      }).catch(() => null);
    }
    return json({ status: v.status === 'grace' ? 'active' : v.status === 'cancelled' ? 'active' : v.status, periodEnd: v.periodEnd });
  } catch (e) {
    await db.from('subscription_events').insert({ user_id: user.id, platform: body.platform ?? 'unknown', event: 'verify_failed', raw: { error: (e as Error).message } });
    return json({ error: (e as Error).message }, 502);
  }
});
