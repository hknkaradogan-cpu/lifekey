import { Platform } from 'react-native';
import { AdEventType, RewardedAd, RewardedAdEventType } from 'react-native-google-mobile-ads';
import { ADS_ENABLED } from './monetization';

export type RewardType = 'ai' | 'docs';

/** What one fully watched rewarded ad grants. */
export const REWARD_RULES = { ai: 3, docs: 2, maxAdsPerDay: 5, maxDocBonus: 20 };

const TEST_REWARDED = Platform.select({ ios: 'ca-app-pub-3940256099942544/1712485313', default: 'ca-app-pub-3940256099942544/5224354917' });
export const REWARDED_UNIT = (Platform.OS === 'ios' ? process.env.EXPO_PUBLIC_ADMOB_REWARDED_IOS : process.env.EXPO_PUBLIC_ADMOB_REWARDED_ANDROID) || TEST_REWARDED;

/**
 * Loads and shows a rewarded ad. Resolves 'earned' ONLY when the AdMob SDK
 * fires EARNED_REWARD (the user watched the required part of the ad).
 * userId + type are passed for AdMob server-side verification (SSV), so that
 * in cloud mode the reward is credited by the server, not by the app.
 */
export function showRewardedAd(type: RewardType, userId: string | null): Promise<'earned' | 'dismissed' | 'unavailable'> {
  return new Promise((resolve) => {
    if (!ADS_ENABLED) return resolve('unavailable');
    let earned = false;
    let settled = false;
    const done = (r: 'earned' | 'dismissed' | 'unavailable') => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsub.forEach((u) => u());
      resolve(r);
    };
    const ad = RewardedAd.createForAdRequest(REWARDED_UNIT, {
      requestNonPersonalizedAdsOnly: true,
      serverSideVerificationOptions: userId ? { userId, customData: type } : undefined,
    });
    const unsub = [
      ad.addAdEventListener(RewardedAdEventType.LOADED, () => ad.show().catch(() => done('unavailable'))),
      ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => (earned = true)),
      ad.addAdEventListener(AdEventType.CLOSED, () => done(earned ? 'earned' : 'dismissed')),
      ad.addAdEventListener(AdEventType.ERROR, () => done('unavailable')),
    ];
    const timer = setTimeout(() => done('unavailable'), 20000); // no fill / offline
    ad.load();
  });
}
