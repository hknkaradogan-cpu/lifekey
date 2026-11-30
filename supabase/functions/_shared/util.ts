import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.45.4';
import { importPKCS8, SignJWT, decodeJwt, decodeProtectedHeader } from 'npm:jose@5.9.6';

export const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' };
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

export const admin = (): SupabaseClient => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

export async function userFrom(req: Request) {
  const client = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
  const { data } = await client.auth.getUser();
  return { user: data.user, client };
}

// ---------- plans ----------
export async function planForProduct(db: SupabaseClient, productId: string): Promise<'monthly' | 'annual' | 'family' | null> {
  const { data } = await db.from('app_config').select('value').eq('key', 'plans').single();
  const plans = (data?.value ?? {}) as Record<string, { product_id: string }>;
  for (const [plan, cfg] of Object.entries(plans)) if (cfg.product_id === productId) return plan as 'monthly' | 'annual' | 'family';
  return null;
}

// ---------- Google Play Developer API ----------
let googleToken: { token: string; exp: number } | null = null;
export async function googleAccessToken(): Promise<string> {
  if (googleToken && googleToken.exp > Date.now() + 60_000) return googleToken.token;
  const sa = JSON.parse(Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON') ?? '{}');
  if (!sa.client_email || !sa.private_key) throw new Error('google_not_configured');
  const key = await importPKCS8(sa.private_key, 'RS256');
  const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/androidpublisher' })
    .setProtectedHeader({ alg: 'RS256' })
    .setIssuer(sa.client_email)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(key);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  if (!res.ok) throw new Error(`google_auth_${res.status}`);
  const j = await res.json();
  googleToken = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return googleToken.token;
}

export interface VerifiedSub {
  productId: string;
  status: 'active' | 'grace' | 'cancelled' | 'expired';
  periodEnd: string;
  autoRenewing: boolean;
  accountId: string | null; // obfuscated account id / appAccountToken = LIFEKEY user id
  originalTransactionId: string | null;
  amountMicros: number | null;
  currency: string | null;
  needsAck: boolean;
}

export async function verifyGoogle(purchaseToken: string): Promise<VerifiedSub> {
  const pkg = Deno.env.get('ANDROID_PACKAGE_NAME') ?? 'com.lifekey.app';
  const token = await googleAccessToken();
  const res = await fetch(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`google_verify_${res.status}`);
  const s = await res.json();
  const item = s.lineItems?.[0] ?? {};
  const expiry = item.expiryTime ?? new Date().toISOString();
  const state: string = s.subscriptionState ?? '';
  const status =
    state === 'SUBSCRIPTION_STATE_ACTIVE' ? 'active'
    : state === 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD' ? 'grace'
    : state === 'SUBSCRIPTION_STATE_CANCELED' && new Date(expiry) > new Date() ? 'cancelled' // cancelled but paid until expiry
    : 'expired';
  return {
    productId: item.productId,
    status,
    periodEnd: expiry,
    autoRenewing: !!item.autoRenewingPlan?.autoRenewEnabled,
    accountId: s.externalAccountIdentifiers?.obfuscatedExternalAccountId ?? null,
    originalTransactionId: s.latestOrderId ?? null,
    amountMicros: item.autoRenewingPlan?.recurringPrice?.units != null ? Number(item.autoRenewingPlan.recurringPrice.units) * 1e6 + Math.round((item.autoRenewingPlan.recurringPrice.nanos ?? 0) / 1000) : null,
    currency: item.autoRenewingPlan?.recurringPrice?.currencyCode ?? null,
    needsAck: s.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING',
  };
}

// ---------- App Store Server API ----------
async function appleJwt(): Promise<string> {
  const keyPem = (Deno.env.get('APPLE_PRIVATE_KEY') ?? '').replace(/\\n/g, '\n');
  const kid = Deno.env.get('APPLE_KEY_ID');
  const iss = Deno.env.get('APPLE_ISSUER_ID');
  if (!keyPem || !kid || !iss) throw new Error('apple_not_configured');
  const key = await importPKCS8(keyPem, 'ES256');
  return new SignJWT({ bid: Deno.env.get('APPLE_BUNDLE_ID') ?? 'com.lifekey.app' })
    .setProtectedHeader({ alg: 'ES256', kid, typ: 'JWT' })
    .setIssuer(iss)
    .setAudience('appstoreconnect-v1')
    .setIssuedAt()
    .setExpirationTime('10m')
    .sign(key);
}

/**
 * Looks the transaction up directly at Apple (authenticated with our key), so
 * the result is trustworthy without trusting anything sent by the device.
 */
export async function verifyApple(transactionId: string): Promise<VerifiedSub> {
  const jwt = await appleJwt();
  for (const host of ['https://api.storekit.itunes.apple.com', 'https://api.storekit-sandbox.itunes.apple.com']) {
    const res = await fetch(`${host}/inApps/v1/transactions/${encodeURIComponent(transactionId)}`, { headers: { Authorization: `Bearer ${jwt}` } });
    if (res.status === 404) continue;
    if (!res.ok) throw new Error(`apple_verify_${res.status}`);
    const { signedTransactionInfo } = await res.json();
    decodeProtectedHeader(signedTransactionInfo);
    const tx = decodeJwt(signedTransactionInfo) as Record<string, any>;
    const exp = new Date(Number(tx.expiresDate ?? 0));
    const revoked = !!tx.revocationDate;
    return {
      productId: tx.productId,
      status: revoked || exp <= new Date() ? 'expired' : 'active',
      periodEnd: exp.toISOString(),
      autoRenewing: true,
      accountId: tx.appAccountToken ?? null,
      originalTransactionId: tx.originalTransactionId ?? null,
      amountMicros: typeof tx.price === 'number' ? tx.price * 1000 : null,
      currency: tx.currency ?? null,
      needsAck: false,
    };
  }
  throw new Error('apple_transaction_not_found');
}

export async function recordSubscription(db: SupabaseClient, userId: string, platform: 'android' | 'ios' | 'web', v: VerifiedSub, purchaseToken: string | null, event: string, raw?: unknown) {
  const plan = await planForProduct(db, v.productId);
  if (!plan) throw new Error('unknown_product');
  const { error } = await db.from('subscriptions').upsert({
    user_id: userId,
    plan,
    platform,
    status: v.status,
    current_period_end: v.periodEnd,
    product_id: v.productId,
    auto_renewing: v.autoRenewing,
    purchase_token: purchaseToken,
    original_transaction_id: v.originalTransactionId,
    cancelled_at: v.status === 'cancelled' ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
  await db.from('subscription_events').insert({ user_id: userId, platform, event, product_id: v.productId, amount_micros: v.amountMicros, currency: v.currency, raw: raw ?? null });
}
