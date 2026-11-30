import { Platform } from 'react-native';

/**
 * Monetization configuration (FREE + ADS + PREMIUM).
 *
 * Ads: Google AdMob. Until real AdMob IDs are supplied at build time, Google's
 * official TEST ad units are used (ads are labelled "Test Ad" and earn nothing).
 * Real IDs: set ADMOB_ANDROID_APP_ID / ADMOB_IOS_APP_ID (app.config.js) and
 * EXPO_PUBLIC_ADMOB_* unit IDs as GitHub secrets.
 *
 * Premium has two payment paths, chosen at runtime:
 *  1. Google Play Billing / Apple IAP — used whenever the store returns our
 *     subscription products (i.e. the app was installed from the store).
 *  2. External payment page (EXPO_PUBLIC_PAYMENT_URL) — for APKs distributed
 *     outside Google Play. Activation is written server-side by the payment
 *     provider's webhook (supabase/functions/payment-webhook).
 */
export const ADS_ENABLED = process.env.EXPO_PUBLIC_ADS_ENABLED !== 'false';

const TEST = {
  banner: Platform.select({ ios: 'ca-app-pub-3940256099942544/2934735716', default: 'ca-app-pub-3940256099942544/6300978111' }),
  interstitial: Platform.select({ ios: 'ca-app-pub-3940256099942544/4411468910', default: 'ca-app-pub-3940256099942544/1033173712' }),
};

export const AD_UNITS = {
  banner: (Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_ADMOB_BANNER_IOS : process.env.EXPO_PUBLIC_ADMOB_BANNER_ANDROID) || TEST.banner,
  interstitial: (Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_IOS : process.env.EXPO_PUBLIC_ADMOB_INTERSTITIAL_ANDROID) || TEST.interstitial,
};
export const USING_TEST_ADS = AD_UNITS.banner === TEST.banner;

export const PRODUCT_IDS = {
  monthly: process.env.EXPO_PUBLIC_IAP_MONTHLY_ID || 'lifekey_premium_monthly',
  annual: process.env.EXPO_PUBLIC_IAP_ANNUAL_ID || 'lifekey_premium_annual',
  family: process.env.EXPO_PUBLIC_IAP_FAMILY_ID || 'lifekey_family_annual',
};
export type PlanKey = keyof typeof PRODUCT_IDS;

export const PAYMENT_URL = process.env.EXPO_PUBLIC_PAYMENT_URL ?? '';

/** Screens where ads must never appear (sensitive documents / processing). */
export const AD_FREE_PLACEMENTS = new Set(['vault', 'document', 'scan', 'assistant', 'premium', 'settings', 'auth']);
