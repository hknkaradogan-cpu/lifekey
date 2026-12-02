import React, { useState } from 'react';
import { Text, View, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Screen, Button, Field, Banner, Chips } from '../src/components/ui';
import { KeyLogo } from '../src/components/KeyLogo';
import { BrandLine } from '../src/components/BrandLine';
import { useI18n } from '../src/i18n';
import { friendlyError } from '../src/lib/errors';
import { useStore, cloudEnabled } from '../src/store';
import { colors, type, space } from '../src/theme';

type Tab = 'signin' | 'register' | 'forgot' | 'device';
const fail = (message: string) => Object.assign(new Error(message), { local: true });
const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

export default function Login() {
  const { t } = useI18n();
  const { signIn, signUp, resetPassword, startLocal } = useStore();
  const [tab, setTab] = useState<Tab>(cloudEnabled ? 'signin' : 'device');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'danger' | 'success'; text: string } | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e: any) {
      setMsg({ tone: 'danger', text: e?.local ? e.message : friendlyError(t, e) });
    } finally {
      setBusy(false);
    }
  };

  const submit = () =>
    run(async () => {
      if (tab === 'device') {
        if (!name.trim()) throw fail(t('auth.nameRequired'));
        await startLocal(name);
        router.replace('/(tabs)');
        return;
      }
      if (!emailOk(email)) throw fail(t('auth.invalidEmail'));
      if (tab === 'forgot') {
        await resetPassword(email);
        setMsg({ tone: 'success', text: t('auth.resetSent') });
        return;
      }
      if (password.length < 8) throw fail(t('auth.passwordShort'));
      if (tab === 'signin') {
        await signIn(email, password);
        router.replace('/(tabs)');
      } else {
        if (!name.trim()) throw fail(t('auth.nameRequired'));
        const r = await signUp(email, password, name);
        if (r.needsVerification) {
          setMsg({ tone: 'success', text: t('auth.verifySent') });
          setTab('signin');
        } else router.replace('/(tabs)');
      }
    });

  const tabs: { value: Tab; label: string }[] = cloudEnabled
    ? [
        { value: 'signin', label: t('auth.signIn') },
        { value: 'register', label: t('auth.register') },
        { value: 'device', label: t('auth.deviceOnly') },
      ]
    : [{ value: 'device', label: t('auth.deviceOnly') }];

  return (
    <Screen>
      <View style={{ alignItems: 'center', marginTop: 40, marginBottom: 28 }}>
        <KeyLogo size={64} />
        <Text style={[type.hero, { marginTop: 14 }]}>{t('auth.welcome')}</Text>
        <Text style={[type.small, { marginTop: 4, textAlign: 'center' }]}>{t('brand.slogan')}</Text>
        <BrandLine style={{ marginTop: 6 }} />
      </View>

      {tabs.length > 1 && tab !== 'forgot' && (
        <View style={{ marginBottom: space.lg }}>
          <Chips options={tabs} value={tab} onChange={(v) => { setTab(v); setMsg(null); }} />
        </View>
      )}

      {!cloudEnabled && <Banner text={t('auth.cloudNotConfigured')} />}
      {tab === 'device' && <Banner tone="warning" text={t('auth.deviceExplain')} />}
      {msg && <Banner tone={msg.tone} text={msg.text} />}

      {(tab === 'register' || tab === 'device') && <Field label={t('auth.name')} value={name} onChangeText={setName} autoComplete="name" />}
      {tab !== 'device' && <Field label={t('auth.email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />}
      {(tab === 'signin' || tab === 'register') && <Field label={t('auth.password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete={tab === 'signin' ? 'password' : 'new-password'} />}

      <Button
        title={tab === 'signin' ? t('auth.signIn') : tab === 'register' ? t('auth.createAccount') : tab === 'forgot' ? t('auth.sendReset') : t('auth.startDevice')}
        onPress={submit}
        loading={busy}
        style={{ marginTop: space.sm }}
      />

      {tab === 'signin' && (
        <Pressable onPress={() => setTab('forgot')} style={{ alignSelf: 'center', padding: 14 }} accessibilityRole="button">
          <Text style={{ color: colors.cyan }}>{t('auth.forgot')}</Text>
        </Pressable>
      )}
      {tab === 'forgot' && (
        <Pressable onPress={() => setTab('signin')} style={{ alignSelf: 'center', padding: 14 }} accessibilityRole="button">
          <Text style={{ color: colors.muted }}>{t('common.back')}</Text>
        </Pressable>
      )}
    </Screen>
  );
}
