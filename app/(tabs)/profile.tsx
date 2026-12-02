import { AdSlot } from '../../src/components/AdSlot';
import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Header, Card, Row, Button, Field, IconName } from '../../src/components/ui';
import { useStore } from '../../src/store';
import { friendlyError } from '../../src/lib/errors';
import { useI18n } from '../../src/i18n';
import { colors, space, type } from '../../src/theme';

export default function Profile() {
  const { profile, mode, isPremium, data, updateProfile, signOut } = useStore();
  const { t, isRTL } = useI18n();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile.full_name);
  const initials = (profile.full_name || '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  const chev = <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={colors.muted} />;

  const menu: { icon: IconName; label: string; href: string }[] = [
    { icon: 'wallet-outline', label: t('money.title'), href: '/money' },
    { icon: 'airplane-outline', label: t('travel.title'), href: '/travel' },
    { icon: 'people-outline', label: t('family.title'), href: '/family' },
    { icon: 'sparkles-outline', label: t('ai.title'), href: '/assistant' },
    { icon: 'notifications-outline', label: t('notifications.title'), href: '/notifications' },
    { icon: 'diamond-outline', label: t('premium.title'), href: '/premium' },
    { icon: 'settings-outline', label: t('settings.title'), href: '/settings' },
  ];

  return (
    <Screen>
      <Header title={t('profile.title')} back={false} icon="person-outline" />
      <Card style={{ alignItems: 'center', paddingVertical: space.xl }}>
        <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: colors.electric, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: colors.white, fontSize: 28, fontWeight: '700' }}>{initials}</Text>
        </View>
        {editing ? (
          <View style={{ alignSelf: 'stretch', marginTop: space.lg }}>
            <Field label={t('auth.name')} value={name} onChangeText={setName} />
            <Button
              title={t('common.save')}
              onPress={async () => {
                if (!name.trim()) return;
                try {
                  await updateProfile({ full_name: name.trim() });
                  setEditing(false);
                } catch (e: any) {
                  Alert.alert(t('errors.saveFailed'), friendlyError(t, e));
                }
              }}
            />
          </View>
        ) : (
          <>
            <Text style={[type.title, { marginTop: 12 }]}>{profile.full_name || '—'}</Text>
            {!!profile.email && <Text style={type.small}>{profile.email}</Text>}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.navy }}>
                <Text style={{ color: colors.muted, fontSize: 12 }}>{mode === 'cloud' ? t('profile.cloud') : t('profile.device')}</Text>
              </View>
              <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: isPremium ? 'rgba(255,176,32,0.18)' : colors.navy }}>
                <Text style={{ color: isPremium ? colors.warning : colors.muted, fontSize: 12 }}>{isPremium ? t('premium.badge') : t('premium.free')}</Text>
              </View>
            </View>
            <Button variant="ghost" title={t('profile.editName')} onPress={() => { setName(profile.full_name); setEditing(true); }} />
          </>
        )}
      </Card>

      <View style={{ flexDirection: 'row', gap: 10, marginVertical: space.md }}>
        {(
          [
            [data.documents.length, 'dash.documents'],
            [data.reminders.filter((r) => !r.done).length, 'profile.reminders'],
            [data.recurring_payments.length, 'profile.payments'],
          ] as const
        ).map(([n, k]) => (
          <Card key={k} style={{ flex: 1, alignItems: 'center', padding: space.md }}>
            <Text style={type.title}>{n}</Text>
            <Text style={[type.tiny, { textAlign: 'center' }]}>{t(k)}</Text>
          </Card>
        ))}
      </View>

      {menu.map((m) => (
        <Row key={m.href} icon={m.icon} title={m.label} right={chev} onPress={() => router.push(m.href as any)} />
      ))}

      <AdSlot placement="profile" />
      <Button
        variant="secondary"
        icon="log-out-outline"
        title={t('profile.signOut')}
        style={{ marginTop: space.lg }}
        onPress={() =>
          Alert.alert(t('profile.signOut'), mode === 'local' ? t('profile.signOutLocal') : '', [
            { text: t('common.cancel'), style: 'cancel' },
            { text: t('profile.signOut'), onPress: async () => { await signOut(); router.replace('/login'); } },
          ])
        }
      />
    </Screen>
  );
}
