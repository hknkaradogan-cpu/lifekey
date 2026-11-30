import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Header, Card, Button, Banner, Chips } from '../src/components/ui';
import { KeyLogo } from '../src/components/KeyLogo';
import { useStore } from '../src/store';
import { useI18n } from '../src/i18n';
import { IAP_ENABLED } from '../src/lib/monetization';
import { FREE_LIMITS, PREMIUM_LIMITS } from '../src/store/types';
import { colors, space, type } from '../src/theme';

type Plan = 'monthly' | 'annual' | 'family';

/**
 * Prices are never hardcoded: they must come from the App Store / Google Play
 * product details. Until store billing is configured, purchase buttons explain
 * that purchases are not available yet instead of pretending to work.
 */
export default function Premium() {
  const { isPremium, mode, refresh } = useStore();
  const { t } = useI18n();
  const [plan, setPlan] = useState<Plan>('annual');

  const rows: [string, string, string][] = [
    ['premium.rowDocs', String(FREE_LIMITS.documents), String(PREMIUM_LIMITS.documents)],
    ['premium.rowReminders', String(FREE_LIMITS.reminders), String(PREMIUM_LIMITS.reminders)],
    ['premium.rowAi', t('premium.perDay', { n: FREE_LIMITS.ai_per_day }), t('premium.perDay', { n: PREMIUM_LIMITS.ai_per_day })],
    ['premium.rowAnalysis', '—', '✓'],
    ['premium.rowReports', t('premium.basic'), t('premium.extended')],
    ['premium.rowAds', t('premium.withAds'), t('premium.adFree')],
    ['premium.rowFamily', '2', '6'],
  ];

  const purchase = () => {
    if (!IAP_ENABLED || mode !== 'cloud') return Alert.alert(t('premium.unavailableTitle'), mode !== 'cloud' ? t('premium.needsCloud') : t('premium.unavailableBody'));
  };
  const restore = async () => {
    if (!IAP_ENABLED || mode !== 'cloud') return Alert.alert(t('premium.unavailableTitle'), mode !== 'cloud' ? t('premium.needsCloud') : t('premium.unavailableBody'));
    await refresh();
  };

  return (
    <Screen>
      <Header title={t('premium.title')} />
      <View style={{ alignItems: 'center', marginVertical: space.lg }}>
        <KeyLogo size={70} />
        <Text style={[type.hero, { marginTop: 10 }]}>LIFEKEY <Text style={{ color: colors.warning }}>Premium</Text></Text>
        <Text style={[type.small, { textAlign: 'center', marginTop: 6 }]}>{t('premium.tagline')}</Text>
      </View>
      {isPremium && <Banner tone="success" text={t('premium.active')} />}
      <Card>
        <View style={{ flexDirection: 'row', paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Text style={[type.tiny, { flex: 2 }]} />
          <Text style={[type.tiny, { flex: 1, textAlign: 'center' }]}>{t('premium.free')}</Text>
          <Text style={[type.tiny, { flex: 1, textAlign: 'center', color: colors.warning }]}>Premium</Text>
        </View>
        {rows.map(([k, f, p]) => (
          <View key={k} style={{ flexDirection: 'row', paddingVertical: 10, alignItems: 'center' }}>
            <Text style={[type.small, { flex: 2, color: colors.white }]}>{t(k)}</Text>
            <Text style={[type.small, { flex: 1, textAlign: 'center' }]}>{f}</Text>
            <Text style={[type.small, { flex: 1, textAlign: 'center', color: colors.white, fontWeight: '600' }]}>{p}</Text>
          </View>
        ))}
      </Card>
      <Text style={[type.section, { marginTop: space.xl, marginBottom: space.sm }]}>{t('premium.choosePlan')}</Text>
      <Chips<Plan> options={(['monthly', 'annual', 'family'] as Plan[]).map((p) => ({ value: p, label: t(`premium.plan.${p}`) }))} value={plan} onChange={setPlan} />
      <Card style={{ marginTop: space.md, flexDirection: 'row', alignItems: 'center' }}>
        <Ionicons name="pricetag-outline" size={20} color={colors.muted} />
        <Text style={[type.small, { marginStart: 10, flex: 1 }]}>{t('premium.priceFromStore')}</Text>
      </Card>
      <Button title={t('premium.subscribe')} onPress={purchase} style={{ marginTop: space.lg }} disabled={isPremium} />
      <Button variant="ghost" title={t('premium.restore')} onPress={restore} style={{ marginTop: 6 }} />
      <Text style={[type.tiny, { textAlign: 'center', marginTop: space.md, lineHeight: 16 }]}>{t('premium.legal')}</Text>
    </Screen>
  );
}
