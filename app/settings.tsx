import React from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import Constants from 'expo-constants';
import { Screen, Header, Card, Chips, ToggleRow, SectionHeader, Button, Row } from '../src/components/ui';
import { useStore } from '../src/store';
import { LANGUAGES, useI18n, Lang } from '../src/i18n';
import { friendlyError } from '../src/lib/errors';
import { CURRENCIES } from '../src/lib/categories';
import { ensureNotificationPermission, cancelAll } from '../src/lib/notifications';
import { colors, space, type } from '../src/theme';
import { BrandLine } from '../src/components/BrandLine';
import { APP_NAME, DEVELOPER_BRAND } from '../src/lib/brand';

export default function Settings() {
  const { prefs, setPrefs, exportData, deleteAccount, mode, save } = useStore();
  const { t, lang, setLang } = useI18n();

  const toggleNotifications = async (v: boolean) => {
    if (v) {
      const ok = await ensureNotificationPermission();
      if (!ok) return Alert.alert(t('settings.notifDenied'));
    } else await cancelAll();
    await setPrefs({ notifications_enabled: v });
  };

  const doExport = async () => {
    try {
      const path = await exportData();
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(path, { mimeType: 'application/json', dialogTitle: t('settings.export') });
      await save('user_activity', { action: 'exported', entity: 'account', label: t('settings.export') } as any);
    } catch (e: any) {
      Alert.alert(t('errors.generic'), friendlyError(t, e));
    }
  };

  const doDelete = () =>
    Alert.alert(t('settings.deleteTitle'), t('settings.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.deleteConfirm'),
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAccount();
            router.replace('/login');
          } catch (e: any) {
            Alert.alert(t('errors.generic'), friendlyError(t, e));
          }
        },
      },
    ]);

  return (
    <Screen>
      <Header title={t('settings.title')} />
      <SectionHeader title={t('settings.language')} />
      {LANGUAGES.map((l) => (
        <Pressable key={l.code} accessibilityRole="radio" accessibilityState={{ checked: lang === l.code }} onPress={() => setLang(l.code as Lang)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Text style={[type.body, { flex: 1 }]}>{l.native}</Text>
          <Ionicons name={lang === l.code ? 'radio-button-on' : 'radio-button-off'} size={22} color={lang === l.code ? colors.cyan : colors.faint} />
        </Pressable>
      ))}

      <SectionHeader title={t('settings.currency')} />
      <Chips options={CURRENCIES.map((c) => ({ value: c, label: c }))} value={prefs.currency} onChange={(c) => setPrefs({ currency: c })} />

      <SectionHeader title={t('settings.notifications')} />
      <ToggleRow label={t('settings.notifToggle')} hint={t('settings.notifHint')} value={prefs.notifications_enabled} onChange={toggleNotifications} />
      <Text style={[type.small, { marginBottom: 6 }]}>{t('settings.defaultLeads')}</Text>
      <Chips
        options={[
          { value: '30,7,1', label: '30 · 7 · 1' },
          { value: '14,3,1', label: '14 · 3 · 1' },
          { value: '7,1', label: '7 · 1' },
          { value: '60,30,7', label: '60 · 30 · 7' },
        ]}
        value={prefs.default_reminder_days.join(',')}
        onChange={(v) => setPrefs({ default_reminder_days: v.split(',').map(Number) })}
      />

      <SectionHeader title={t('settings.privacy')} />
      <ToggleRow label={t('settings.aiConsent')} hint={t('settings.aiConsentHint')} value={prefs.ai_consent} onChange={(v) => setPrefs({ ai_consent: v })} />
      <Card style={{ marginBottom: space.sm }}>
        <Text style={[type.body, { fontWeight: '600', marginBottom: 6 }]}>{t('settings.securityTitle')}</Text>
        <Text style={[type.small, { lineHeight: 19 }]}>{mode === 'cloud' ? t('settings.securityCloud') : t('settings.securityDevice')}</Text>
      </Card>
      <Row icon="download-outline" title={t('settings.export')} subtitle={t('settings.exportHint')} onPress={doExport} />
      <Row icon="diamond-outline" title={t('premium.title')} onPress={() => router.push('/premium')} />

      <SectionHeader title={t('settings.about')} />
      <Card style={{ marginBottom: space.sm }}>
        <Text style={[type.body, { fontWeight: '600' }]}>{APP_NAME} {Constants.expoConfig?.version ?? ''}</Text>
        <Text style={[type.small, { marginTop: 4 }]}>{t('brand.slogan')}</Text>
        <Text style={[type.small, { marginTop: 10 }]}>{t('settings.developer')}: {DEVELOPER_BRAND}</Text>
      </Card>
      <Row icon="shield-checkmark-outline" title={t('settings.privacyPolicy')} onPress={() => router.push('/legal/privacy')} />
      <Row icon="document-text-outline" title={t('settings.terms')} onPress={() => router.push('/legal/terms')} />

      <SectionHeader title={t('settings.account')} />
      <Button variant="danger" icon="trash-outline" title={t('settings.deleteAccount')} onPress={doDelete} />

      <Text style={[type.tiny, { textAlign: 'center', marginTop: space.xl }]}>LIFEKEY {Constants.expoConfig?.version ?? ''} · {t('brand.slogan')}</Text>
      <BrandLine style={{ marginTop: 6 }} />
      <View style={{ height: 20 }} />
    </Screen>
  );
}
