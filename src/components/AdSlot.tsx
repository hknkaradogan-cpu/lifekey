import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { ADS_ENABLED, AD_FREE_PLACEMENTS, AD_UNITS } from '../lib/monetization';
import { useStore } from '../store';
import { useI18n } from '../i18n';
import { colors, radius, space } from '../theme';

/**
 * Banner for free users on non-sensitive screens, with a "Remove ads" link
 * that leads to the Premium payment screen. Hidden for Premium users, on
 * sensitive screens, and whenever an ad fails to load.
 */
export function AdSlot({ placement }: { placement: string }) {
  const { isPremium } = useStore();
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  if (!ADS_ENABLED || isPremium || AD_FREE_PLACEMENTS.has(placement) || failed) return null;
  return (
    <View style={{ marginTop: space.lg, alignItems: 'center', borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.navy, borderWidth: 1, borderColor: colors.border, paddingTop: 4 }}>
      <View style={{ flexDirection: 'row', alignSelf: 'stretch', justifyContent: 'space-between', paddingHorizontal: 10, paddingBottom: 4 }}>
        <Text style={{ color: colors.faint, fontSize: 10 }}>{t('ads.label')}</Text>
        <Pressable accessibilityRole="link" hitSlop={8} onPress={() => router.push('/premium')}>
          <Text style={{ color: colors.cyan, fontSize: 11, fontWeight: '600' }}>{t('ads.remove')}</Text>
        </Pressable>
      </View>
      <BannerAd unitId={AD_UNITS.banner} size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER} requestOptions={{ requestNonPersonalizedAdsOnly: true }} onAdFailedToLoad={() => setFailed(true)} />
    </View>
  );
}
