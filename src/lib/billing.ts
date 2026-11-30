import { Platform } from 'react-native';
import {
  initConnection,
  fetchProducts,
  getAvailablePurchases,
  requestPurchase,
  finishTransaction,
  restorePurchases,
  purchaseUpdatedListener,
  purchaseErrorListener,
  ErrorCode,
  type Purchase,
  type ProductSubscription,
} from 'expo-iap';
import { PRODUCT_IDS, PlanKey } from './monetization';
import { supabase } from './supabase';

export interface StorePlan {
  plan: PlanKey;
  productId: string;
  displayPrice: string; // localized price string supplied by the store — never hardcoded
  offerToken?: string;
}

let connected = false;

async function connect(): Promise<boolean> {
  if (connected) return true;
  try {
    connected = await initConnection();
  } catch {
    connected = false;
  }
  return connected;
}

/** Returns store plans, or [] when the store is unavailable (e.g. APK not installed from Google Play). */
export async function loadStorePlans(): Promise<StorePlan[]> {
  if (!(await connect())) return [];
  try {
    const products = ((await fetchProducts({ skus: Object.values(PRODUCT_IDS), type: 'subs' })) ?? []) as ProductSubscription[];
    const out: StorePlan[] = [];
    for (const plan of Object.keys(PRODUCT_IDS) as PlanKey[]) {
      const p = products.find((x) => x.id === PRODUCT_IDS[plan]);
      if (!p) continue;
      const offer = p.platform === 'android' ? p.subscriptionOfferDetailsAndroid?.[0] : undefined;
      const price = offer?.pricingPhases?.pricingPhaseList?.slice(-1)[0]?.formattedPrice ?? p.displayPrice;
      out.push({ plan, productId: p.id, displayPrice: price, offerToken: offer?.offerToken });
    }
    return out;
  } catch {
    return [];
  }
}

/** Starts the native store payment sheet. Completion arrives via listenForPurchases. */
export async function buyPlan(p: StorePlan, userId: string | null) {
  await requestPurchase({
    type: 'subs',
    request: {
      android: { skus: [p.productId], subscriptionOffers: p.offerToken ? [{ sku: p.productId, offerToken: p.offerToken }] : undefined, obfuscatedAccountIdAndroid: userId ?? undefined },
      ios: { sku: p.productId, appAccountToken: userId && /^[0-9a-f-]{36}$/i.test(userId) ? userId : undefined },
    },
  });
}

/**
 * Sends a completed purchase to the server, which verifies it with Google Play /
 * App Store and writes the subscriptions table. Premium is granted only from
 * that server record.
 */
async function handlePurchase(purchase: Purchase): Promise<boolean> {
  let verified = false;
  if (supabase) {
    const { data, error } = await supabase.functions.invoke('verify-purchase', {
      body: { platform: Platform.OS, productId: purchase.productId, purchaseToken: purchase.purchaseToken ?? null, transactionId: purchase.transactionId ?? purchase.id },
    });
    verified = !error && data?.status === 'active';
  }
  // Acknowledge in any case: an unacknowledged Google Play purchase is refunded after 3 days.
  // If verification failed, "Restore purchases" retries it later.
  await finishTransaction({ purchase, isConsumable: false });
  return verified;
}

export function listenForPurchases(opts: { onDone: (verified: boolean) => void; onError: (cancelled: boolean, message: string) => void }) {
  const a = purchaseUpdatedListener(async (purchase) => {
    try {
      opts.onDone(await handlePurchase(purchase));
    } catch (e: any) {
      opts.onError(false, e?.message ?? 'purchase_failed');
    }
  });
  const b = purchaseErrorListener((err) => opts.onError(err.code === ErrorCode.UserCancelled, err.message));
  return () => {
    a.remove();
    b.remove();
  };
}

/**
 * Restore: re-sends the store's existing purchases to the server for
 * verification. The device result itself is never treated as proof of Premium;
 * the caller must refresh the server-side subscription afterwards.
 */
export async function restoreStorePurchases(): Promise<number> {
  if (!supabase || !(await connect())) return 0;
  await restorePurchases().catch(() => {});
  const purchases = (await getAvailablePurchases().catch(() => [])) ?? [];
  let sent = 0;
  for (const p of purchases) {
    if (!Object.values(PRODUCT_IDS).includes(p.productId)) continue;
    const { error } = await supabase.functions.invoke('verify-purchase', {
      body: { platform: Platform.OS, productId: p.productId, purchaseToken: p.purchaseToken ?? null, transactionId: p.transactionId ?? p.id },
    });
    if (!error) sent++;
  }
  return sent;
}
