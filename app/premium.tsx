import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { deepLinkToSubscriptions } from 'expo-iap';
import { Screen, Header, Card, Button, Banner } from '../src/components/ui';
import { KeyLogo } from '../src/components/KeyLogo';
import { RewardOffer } from '../src/components/RewardOffer';
import { useStore, cloudEnabled } from '../src/store';
import { friendlyError } from '../src/lib/errors';
import { useI18n } from '../src/i18n';
import { PAYMENT_URL, PlanKey } from '../src/lib/monetization';
import { buyPlan, listenForPurchases, loadStorePlans, restoreStorePurchases, StorePlan } from '../src/lib/billing';
import { FREE_LIMITS, PREMIUM_LIMITS } from '../src/store/types';
import { colors, radius, space, type } from '../src/theme';

/**
 * Payment screen. Two real payment paths, never simulated:
 *  - Google Play / App Store (when the store returns our products)
 *  - External payment page (APK distributed outside Google Play)
 * Premium is unlocked only from the server-verified subscriptions record.
 */
export default function Premium() {
  const { isPremium, mode, userId, profile, refresh, signOut } = useStore();
  const { t } = useI18n();
  const [plans, setPlans] = useState<StorePlan[] | null>(null);
  const [plan, setPlan] = useState<PlanKey>('annual');
  const [busy, setBusy] = useState(false);
  const [pendingExternal, setPendingExternal] = useState(false);

  useEffect(() => {
    let alive = true;
    loadStorePlans().then((p) => alive && setPlans(p));
    const stop = listenForPurchases({
      onDone: async (verified) => {
        setBusy(false);
        await refresh();
        Alert.alert(verified ? t('premium.thanksTitle') : t('premium.verifyPendingTitle'), verified ? t('premium.thanksBody') : t('premium.verifyPendingBody'));
      },
      onError: (cancelled, message) => {
        setBusy(false);
        if (!cancelled) Alert.alert(t('premium.purchaseFailed'), friendlyError(t, message));
      },
    });
    return () => {
      alive = false;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const storeAvailable = !!plans && plans.length > 0;
  const selected = plans?.find((p) => p.plan === plan);
  const canPayExternally = !storeAvailable && PAYMENT_URL.startsWith('https://');

  const rows: [string, string, string][] = [
    ['premium.rowDocs', String(FREE_LIMITS.documents), String(PREMIUM_LIMITS.documents)],
    ['premium.rowReminders', String(FREE_LIMITS.reminders), String(PREMIUM_LIMITS.reminders)],
    ['premium.rowAi', t('premium.perDay', { n: FREE_LIMITS.ai_per_day }), t('premium.perDay', { n: PREMIUM_LIMITS.ai_per_day })],
    ['premium.rowAnalysis', '—', '✓'],
    ['premium.rowReports', t('premium.basic'), t('premium.extended')],
    ['premium.rowAds', t('premium.withAds'), t('premium.adFree')],
    ['premium.rowFamily', '2', '6'],
  ];

  const pay = async () => {
    if (mode !== 'cloud') return;
    if (storeAvailable && selected) {
      setBusy(true);
      try {
        await buyPlan(selected, userId);
      } catch (e: any) {
        setBusy(false);
        Alert.alert(t('premium.purchaseFailed'), friendlyError(t, e));
      }
      return;
    }
    if (canPayExternally && userId) {
      const sep = PAYMENT_URL.includes('?') ? '&' : '?';
      await Linking.openURL(`${PAYMENT_URL}${sep}plan=${plan}&uid=${encodeURIComponent(userId)}&email=${encodeURIComponent(profile.email ?? '')}`);
      setPendingExternal(true);
    }
  };

  const restore = async () => {
    setBusy(true);
    try {
      if (storeAvailable) await restoreStorePurchases();
      await refresh();
      Alert.alert(t('premium.restoreDone'));
    } finally {
      setBusy(false);
    }
  };

  const ctaBlock = () => {
    if (isPremium)
      return (
        <>
          <Banner tone="success" text={t('premium.active')} />
          {storeAvailable && <Button variant="secondary" title={t('premium.manage')} onPress={() => deepLinkToSubscriptions({}).catch(() => {})} />}
        </>
      );
    if (!cloudEnabled) return <Banner tone="warning" text={t('premium.notInThisBuild')} />;
    if (mode !== 'cloud')
      return (
        <>
          <Banner text={t('premium.needsCloud')} icon="person-add-outline" />
          <Button title={t('premium.createAccount')} onPress={async () => { await signOut(); router.replace('/login'); }} />
        </>
      );
    if (plans === null) return <ActivityIndicator color={colors.cyan} style={{ margin: 20 }} />;
    if (!storeAvailable && !canPayExternally) return <Banner tone="warning" text={t('premium.unavailableBody')} />;
    return (
      <>
        <Button title={storeAvailable ? t('premium.subscribeStore') : t('premium.subscribeWeb')} icon="lock-closed" onPress={pay} loading={busy} />
        {pendingExternal && <Button variant="secondary" title={t('premium.iPaid')} onPress={restore} loading={busy} style={{ marginTop: 10 }} />}
      </>
    );
  };

  const PlanCard = ({ p }: { p: PlanKey }) => {
    const sp = plans?.find((x) => x.plan === p);
    const active = plan === p;
    return (
      <Pressable accessibilityRole="radio" accessibilityState={{ checked: active }} onPress={() => setPlan(p)} style={{ flexDirection: 'row', alignItems: 'center', padding: space.lg, borderRadius: radius.lg, borderWidth: 1.5, borderColor: active ? colors.electric : colors.border, backgroundColor: active ? 'rgba(38,159,255,0.10)' : colors.card, marginBottom: 10 }}>
        <Ionicons name={active ? 'radio-button-on' : 'radio-button-off'} size={22} color={active ? colors.cyan : colors.faint} />
        <View style={{ flex: 1, marginStart: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={[type.body, { fontWeight: '700' }]}>{t(`premium.plan.${p}`)}</Text>
            {p === 'annual' && (
              <View style={{ backgroundColor: colors.warning, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
                <Text style={{ color: colors.midnight, fontSize: 10, fontWeight: '800' }}>{t('premium.bestValue')}</Text>
              </View>
            )}
          </View>
          <Text style={type.small}>{t(`premium.planDesc.${p}`)}</Text>
        </View>
        <Text style={[type.body, { fontWeight: '700' }]}>{sp?.displayPrice ?? ''}</Text>
      </Pressable>
    );
  };

  return (
    <Screen>
      <Header title={t('premium.title')} />
      <View style={{ alignItems: 'center', marginVertical: space.md }}>
        <KeyLogo size={64} />
        <Text style={[type.hero, { marginTop: 10 }]}>
          LIFEKEY <Text style={{ color: colors.warning }}>Premium</Text>
        </Text>
        <Text style={[type.small, { textAlign: 'center', marginTop: 6 }]}>{t('premium.tagline')}</Text>
      </View>

      <Card>
        <View style={{ flexDirection: 'row', paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Text style={[type.tiny, { flex: 2 }]} />
          <Text style={[type.tiny, { flex: 1, textAlign: 'center' }]}>{t('premium.free')}</Text>
          <Text style={[type.tiny, { flex: 1, textAlign: 'center', color: colors.warning }]}>Premium</Text>
        </View>
        {rows.map(([k, f, p]) => (
          <View key={k} style={{ flexDirection: 'row', paddingVertical: 9, alignItems: 'center' }}>
            <Text style={[type.small, { flex: 2, color: colors.white }]}>{t(k)}</Text>
            <Text style={[type.small, { flex: 1, textAlign: 'center' }]}>{f}</Text>
            <Text style={[type.small, { flex: 1, textAlign: 'center', color: colors.white, fontWeight: '600' }]}>{p}</Text>
          </View>
        ))}
      </Card>

      {!isPremium && (
        <>
          <Text style={[type.section, { marginTop: space.xl, marginBottom: space.md }]}>{t('premium.choosePlan')}</Text>
          <PlanCard p="monthly" />
          <PlanCard p="annual" />
          <PlanCard p="family" />
          {!storeAvailable && plans !== null && <Text style={[type.tiny, { marginBottom: space.md }]}>{t('premium.priceAtCheckout')}</Text>}
        </>
      )}

      <View style={{ marginTop: space.sm }}>{ctaBlock()}</View>

      <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginTop: space.lg }}>
        {(
          [
            ['shield-checkmark-outline', storeAvailable ? 'premium.trustStore' : 'premium.trustSecure'],
            ['close-circle-outline', 'premium.trustCancel'],
            ['refresh-outline', 'premium.trustRestore'],
          ] as const
        ).map(([icon, k]) => (
          <View key={k} style={{ alignItems: 'center', flex: 1 }}>
            <Ionicons name={icon} size={20} color={colors.cyan} />
            <Text style={[type.tiny, { textAlign: 'center', marginTop: 4 }]}>{t(k)}</Text>
          </View>
        ))}
      </View>

      {mode === 'cloud' && !isPremium && <Button variant="ghost" title={t('premium.restore')} onPress={restore} style={{ marginTop: 6 }} />}

      <RewardOffer />

      <Text style={[type.tiny, { textAlign: 'center', marginTop: space.lg, lineHeight: 16 }]}>{storeAvailable ? t('premium.legal') : t('premium.legalWeb')}</Text>
    </Screen>
  );
}
