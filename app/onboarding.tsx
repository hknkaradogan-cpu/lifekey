import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Button, Card, IconBadge, ToggleRow } from '../src/components/ui';
import { KeyLogo } from '../src/components/KeyLogo';
import { BrandLine } from '../src/components/BrandLine';
import { LANGUAGES, suggestedDeviceLanguage, useI18n, Lang } from '../src/i18n';
import { useStore } from '../src/store';
import { colors, type, space } from '../src/theme';
import { ensureNotificationPermission } from '../src/lib/notifications';

export default function Onboarding() {
  const { t, lang, setLang } = useI18n();
  const { setPrefs, prefs } = useStore();
  const [step, setStep] = useState(0);
  const [aiConsent, setAiConsent] = useState(prefs.ai_consent);
  const [notify, setNotify] = useState(true);
  const suggested = suggestedDeviceLanguage();

  const finish = async () => {
    if (notify) await ensureNotificationPermission().catch(() => false);
    await setPrefs({ onboarded: true, ai_consent: aiConsent, notifications_enabled: notify, language: lang });
    router.replace('/login');
  };

  return (
    <Screen>
      <View style={{ alignItems: 'center', marginTop: 28, marginBottom: 20 }}>
        <KeyLogo size={72} />
        <Text style={[type.hero, { marginTop: 12, letterSpacing: 4 }]}>
          LIFE<Text style={{ color: colors.electric }}>KEY</Text>
        </Text>
        <Text style={[type.small, { marginTop: 4 }]}>{t('brand.slogan')}</Text>
        <BrandLine style={{ marginTop: 8 }} />
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 22 }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ width: i === step ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: i === step ? colors.cyan : colors.border }} />
        ))}
      </View>

      {step === 0 && (
        <>
          <Text style={[type.title, { marginBottom: 4 }]}>{t('onboarding.chooseLanguage')}</Text>
          <Text style={[type.small, { marginBottom: space.lg }]}>{t('onboarding.suggested', { lang: LANGUAGES.find((l) => l.code === suggested)!.native })}</Text>
          {LANGUAGES.map((l) => (
            <Card key={l.code} onPress={() => setLang(l.code as Lang)} accessibilityLabel={l.native} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10, borderColor: lang === l.code ? colors.electric : colors.border }}>
              <Text style={[type.body, { flex: 1, fontWeight: '600' }]}>{l.native}</Text>
              {l.code === suggested && <Text style={[type.tiny, { color: colors.cyan, marginEnd: 10 }]}>{t('onboarding.device')}</Text>}
              <Ionicons name={lang === l.code ? 'radio-button-on' : 'radio-button-off'} size={22} color={lang === l.code ? colors.cyan : colors.faint} />
            </Card>
          ))}
          <Button title={t('common.continue')} onPress={() => setStep(1)} style={{ marginTop: space.lg }} />
        </>
      )}

      {step === 1 && (
        <>
          <Text style={[type.title, { marginBottom: space.lg }]}>{t('onboarding.whatTitle')}</Text>
          {(
            [
              ['shield-checkmark-outline', 'vault'],
              ['sparkles-outline', 'ai'],
              ['notifications-outline', 'reminders'],
              ['people-outline', 'family'],
            ] as const
          ).map(([icon, k]) => (
            <Card key={k} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
              <IconBadge name={icon} color={colors.cyan} />
              <View style={{ flex: 1, marginStart: space.md }}>
                <Text style={[type.body, { fontWeight: '700' }]}>{t(`onboarding.f.${k}.title`)}</Text>
                <Text style={[type.small, { marginTop: 2 }]}>{t(`onboarding.f.${k}.body`)}</Text>
              </View>
            </Card>
          ))}
          <Button title={t('common.continue')} onPress={() => setStep(2)} style={{ marginTop: space.lg }} />
        </>
      )}

      {step === 2 && (
        <>
          <Text style={[type.title, { marginBottom: 6 }]}>{t('onboarding.privacyTitle')}</Text>
          <Text style={[type.small, { marginBottom: space.lg, lineHeight: 19 }]}>{t('onboarding.privacyBody')}</Text>
          <ToggleRow label={t('onboarding.notifyLabel')} hint={t('onboarding.notifyHint')} value={notify} onChange={setNotify} />
          <ToggleRow label={t('onboarding.aiLabel')} hint={t('onboarding.aiHint')} value={aiConsent} onChange={setAiConsent} />
          <Button title={t('onboarding.start')} onPress={finish} style={{ marginTop: space.lg }} />
        </>
      )}

      {step > 0 && (
        <Pressable onPress={() => setStep(step - 1)} style={{ alignSelf: 'center', padding: 14 }} accessibilityRole="button">
          <Text style={{ color: colors.muted }}>{t('common.back')}</Text>
        </Pressable>
      )}
    </Screen>
  );
}
