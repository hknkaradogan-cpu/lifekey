// Receives store lifecycle events and re-verifies them with the store:
//  - Google Play Real-time Developer Notifications (Pub/Sub push):
//      POST /store-notifications?source=google&secret=<STORE_NOTIFY_SECRET>
//  - App Store Server Notifications V2:
//      POST /store-notifications?source=apple&secret=<STORE_NOTIFY_SECRET>
// Renewals, cancellations, grace periods, expirations and refunds update the
// subscriptions table. Payload contents are never trusted on their own: the
// subscription is always re-fetched from Google/Apple with our credentials.
import { decodeJwt } from 'npm:jose@5.9.6';
import { admin, json, recordSubscription, verifyApple, verifyGoogle } from '../_shared/util.ts';

const EVENT_GOOGLE: Record<number, string> = { 1: 'restored', 2: 'renewed', 3: 'cancelled', 4: 'purchased', 5: 'on_hold', 6: 'grace', 7: 'restarted', 12: 'refunded', 13: 'expired' };

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const secret = Deno.env.get('STORE_NOTIFY_SECRET');
  if (!secret || url.searchParams.get('secret') !== secret) return json({ error: 'forbidden' }, 403);
  const db = admin();
  const body = await req.json().catch(() => null);
  if (!body) return json({ error: 'bad_request' }, 400);

  try {
    if (url.searchParams.get('source') === 'google') {
      const msg = JSON.parse(atob(body.message?.data ?? '') || '{}');
      const n = msg.subscriptionNotification;
      if (!n?.purchaseToken) return json({ ok: true, ignored: true }); // test notification etc.
      const { data: row } = await db.from('subscriptions').select('user_id').eq('purchase_token', n.purchaseToken).maybeSingle();
      const v = await verifyGoogle(n.purchaseToken);
      const userId = row?.user_id ?? v.accountId;
      if (!userId) return json({ ok: true, unmatched: true });
      if (n.notificationType === 12) v.status = 'expired'; // revoked / refunded
      await recordSubscription(db, userId, 'android', v, n.purchaseToken, EVENT_GOOGLE[n.notificationType] ?? `google_${n.notificationType}`, n);
      return json({ ok: true });
    }

    if (url.searchParams.get('source') === 'apple') {
      const payload = decodeJwt(body.signedPayload ?? '') as any;
      const txInfo = payload?.data?.signedTransactionInfo ? (decodeJwt(payload.data.signedTransactionInfo) as any) : null;
      if (!txInfo?.transactionId) return json({ ok: true, ignored: true });
      const v = await verifyApple(String(txInfo.transactionId)); // authoritative lookup at Apple
      const { data: row } = await db.from('subscriptions').select('user_id').eq('original_transaction_id', v.originalTransactionId).maybeSingle();
      const userId = row?.user_id ?? v.accountId;
      if (!userId) return json({ ok: true, unmatched: true });
      const type = String(payload.notificationType ?? '').toLowerCase();
      if (type === 'refund' || type === 'revoke') v.status = 'expired';
      if (type === 'did_change_renewal_status' && payload.subtype === 'AUTO_RENEW_DISABLED') v.status = 'cancelled';
      await recordSubscription(db, userId, 'ios', v, null, type || 'apple_event', { type, subtype: payload.subtype });
      return json({ ok: true });
    }
    return json({ error: 'unknown_source' }, 400);
  } catch (e) {
    // Non-2xx makes Google/Apple retry later.
    return json({ error: (e as Error).message }, 500);
  }
});
