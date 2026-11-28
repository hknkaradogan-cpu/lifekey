/**
 * Monetization configuration.
 *
 * Ads (Google AdMob) and in-app purchases (Google Play Billing / Apple IAP)
 * need store accounts, product IDs and AdMob app IDs that only the app owner
 * can create. Until those are provided at build time, LIFEKEY shows no ads
 * and the Premium screen reports that purchases are not yet available —
 * nothing is faked.
 *
 * To enable (see docs/SETUP.md):
 *  - EXPO_PUBLIC_ADMOB_ENABLED=true + AdMob app IDs → install react-native-google-mobile-ads
 *  - EXPO_PUBLIC_IAP_ENABLED=true + product IDs → install react-native-iap
 * Subscription status is always verified server-side (subscriptions table,
 * written only by the verify-purchase edge function).
 */
export const ADS_ENABLED = process.env.EXPO_PUBLIC_ADMOB_ENABLED === 'true';
export const IAP_ENABLED = process.env.EXPO_PUBLIC_IAP_ENABLED === 'true';

export const PRODUCT_IDS = {
  monthly: process.env.EXPO_PUBLIC_IAP_MONTHLY_ID ?? 'lifekey_premium_monthly',
  annual: process.env.EXPO_PUBLIC_IAP_ANNUAL_ID ?? 'lifekey_premium_annual',
  family: process.env.EXPO_PUBLIC_IAP_FAMILY_ID ?? 'lifekey_family_annual',
};

/** Screens where ads must never appear (sensitive documents / processing). */
export const AD_FREE_PLACEMENTS = new Set(['vault', 'document', 'scan', 'assistant']);
