// AdMob rewarded-ad Server-Side Verification callback.
// Configure in AdMob → Ad unit (rewarded) → Server-side verification → Callback URL:
//   https://<project>.functions.supabase.co/admob-ssv
// Google signs every callback (ECDSA P-256); we verify the signature with Google's
// published keys before crediting. Rewards are idempotent per transaction_id and
// capped per user per day from app_config.rewards.
import { admin } from '../_shared/util.ts';
import { b64url, derToRaw } from '../_shared/ecdsa.ts';

const KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';
let keyCache: { at: number; keys: Map<string, CryptoKey> } | null = null;

async function getKeys(): Promise<Map<string, CryptoKey>> {
  if (keyCache && Date.now() - keyCache.at < 6 * 3600_000) return keyCache.keys;
  const res = await fetch(KEYS_URL);
  const { keys } = await res.json();
  const map = new Map<string, CryptoKey>();
  for (const k of keys) {
    const der = Uint8Array.from(atob(k.base64), (c) => c.charCodeAt(0));
    map.set(String(k.keyId), await crypto.subtle.importKey('spki', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']));
  }
  keyCache = { at: Date.now(), keys: map };
  return map;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const query = url.search.slice(1);
  const sigIdx = query.indexOf('&signature=');
  if (sigIdx < 0) return new Response('missing signature', { status: 400 });
  const message = new TextEncoder().encode(query.slice(0, sigIdx));
  const p = url.searchParams;
  const keys = await getKeys();
  const key = keys.get(p.get('key_id') ?? '');
  if (!key) return new Response('unknown key', { status: 400 });
  const valid = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, derToRaw(b64url(p.get('signature') ?? '')), message);
  if (!valid) return new Response('bad signature', { status: 403 });

  const userId = p.get('user_id') ?? '';
  const type = p.get('custom_data') === 'docs' ? 'docs' : 'ai';
  const tx = p.get('transaction_id') ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(userId) || !tx) return new Response('ok'); // e.g. AdMob "verify URL" test ping

  const db = admin();
  const { data: cfg } = await db.from('app_config').select('value').eq('key', 'rewards').single();
  const rules = { ai: 3, docs: 2, max_ads_per_day: 5, ...(cfg?.value ?? {}) };
  const { data: r } = await db.rpc('rewards_for', { uid: userId });
  const today = Array.isArray(r) ? r[0] : r;
  if ((today?.ads_today ?? 0) >= rules.max_ads_per_day) return new Response('daily cap reached');

  const { error } = await db.from('reward_ledger').insert({ user_id: userId, reward_type: type, amount: rules[type], transaction_id: tx, ad_unit: p.get('ad_unit') });
  if (error && !String(error.message).includes('duplicate')) return new Response('error', { status: 500 });
  await db.from('ad_events').insert({ user_id: userId, event: 'rewarded_completed', placement: type });
  return new Response('ok');
});
