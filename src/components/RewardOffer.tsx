import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useStore } from '../store';
import { useI18n } from '../i18n';
import { REWARD_RULES, RewardType, showRewardedAd } from '../lib/rewarded';
import { ADS_ENABLED } from '../lib/monetization';
import { colors, radius, space, type as typo } from '../theme';

/** "Watch an ad, earn credits" for free users. Credit is granted only after EARNED_REWARD (+ server SSV in cloud mode). */
export function RewardOffer({ types = ['ai', 'docs'], onEarned }: { types?: RewardType[]; onEarned?: (t: RewardType) => void }) {
  const { isPremium, rewards, creditReward, userId, mode } = useStore();
  const { t } = useI18n();
  const [busy, setBusy] = useState<RewardType | null>(null);
  if (isPremium || !ADS_ENABLED) return null;
  const left = REWARD_RULES.maxAdsPerDay - rewards.adsToday;

  const watch = async (rt: RewardType) => {
    if (left <= 0) return Alert.alert(t('rewards.dailyLimit', { n: REWARD_RULES.maxAdsPerDay }));
    setBusy(rt);
    try {
      const r = await showRewardedAd(rt, mode === 'cloud' ? userId : null);
      if (r === 'unavailable') return Alert.alert(t('rewards.noAd'));
      if (r === 'dismissed') return Alert.alert(t('rewards.notFinished'));
      const ok = await creditReward(rt);
      if (!ok) return Alert.alert(t('rewards.notVerified'));
      onEarned?.(rt);
      Alert.alert(t('rewards.earnedTitle'), rt === 'ai' ? t('rewards.earnedAi', { n: REWARD_RULES.ai }) : t('rewards.earnedDocs', { n: REWARD_RULES.docs }));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ backgroundColor: colors.card, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: space.lg, marginTop: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
        <Ionicons name="gift-outline" size={20} color={colors.cyan} />
        <Text style={[typo.section, { marginStart: 8, flex: 1 }]}>{t('rewards.title')}</Text>
        <Text style={typo.tiny}>{t('rewards.left', { n: Math.max(0, left), max: REWARD_RULES.maxAdsPerDay })}</Text>
      </View>
      <Text style={[typo.small, { marginBottom: space.md }]}>{t('rewards.body')}</Text>
      {types.map((rt) => (
        <Pressable
          key={rt}
          accessibilityRole="button"
          disabled={!!busy || left <= 0}
          onPress={() => watch(rt)}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: radius.md, backgroundColor: pressed ? colors.cardHigh : colors.navy, borderWidth: 1, borderColor: colors.border, marginBottom: 8, opacity: left <= 0 ? 0.5 : 1 })}
        >
          <Ionicons name="play-circle" size={22} color={colors.electric} />
          <Text style={[typo.body, { marginStart: 10, flex: 1 }]}>{rt === 'ai' ? t('rewards.watchAi', { n: REWARD_RULES.ai }) : t('rewards.watchDocs', { n: REWARD_RULES.docs })}</Text>
          {busy === rt && <ActivityIndicator color={colors.cyan} />}
        </Pressable>
      ))}
      <Text style={typo.tiny}>{t('rewards.status', { ai: rewards.aiToday, docs: rewards.docBonus })}</Text>
    </View>
  );
}
