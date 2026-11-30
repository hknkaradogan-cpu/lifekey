import mobileAds, { AdEventType, AdsConsent, InterstitialAd, MaxAdContentRating } from 'react-native-google-mobile-ads';
import { ADS_ENABLED, AD_UNITS } from './monetization';

let initialized = false;
let interstitial: InterstitialAd | null = null;
let loaded = false;
let actionCount = 0;
let lastShown = 0;

const ACTIONS_BETWEEN = 4; // show at most once every 4 completed actions…
const COOLDOWN_MS = 3 * 60 * 1000; // …and never more than once per 3 minutes

/**
 * Gathers consent (Google UMP form where required, e.g. EEA/UK — GDPR/KVKK)
 * and initializes AdMob. Ads are always requested as non-personalised, and no
 * document or personal data is ever passed to the ad SDK.
 */
export async function initAds() {
  if (!ADS_ENABLED || initialized) return;
  initialized = true;
  try {
    await AdsConsent.gatherConsent().catch(() => null);
    await mobileAds().setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.PG, tagForChildDirectedTreatment: false, tagForUnderAgeOfConsent: false });
    await mobileAds().initialize();
    loadInterstitial();
  } catch {
    /* ads are optional — never block the app */
  }
}

function loadInterstitial() {
  interstitial = InterstitialAd.createForAdRequest(AD_UNITS.interstitial, { requestNonPersonalizedAdsOnly: true });
  loaded = false;
  interstitial.addAdEventListener(AdEventType.LOADED, () => (loaded = true));
  interstitial.addAdEventListener(AdEventType.CLOSED, () => loadInterstitial());
  interstitial.addAdEventListener(AdEventType.ERROR, () => {
    loaded = false;
    setTimeout(loadInterstitial, 60_000);
  });
  interstitial.load();
}

/** Call after a completed, non-sensitive action (e.g. saving an expense). */
export function maybeShowInterstitial(isPremium: boolean) {
  if (!ADS_ENABLED || isPremium || !initialized) return;
  actionCount++;
  if (actionCount < ACTIONS_BETWEEN || Date.now() - lastShown < COOLDOWN_MS || !loaded || !interstitial) return;
  actionCount = 0;
  lastShown = Date.now();
  interstitial.show().catch(() => {});
}
