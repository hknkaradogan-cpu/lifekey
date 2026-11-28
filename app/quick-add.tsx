import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconBadge, IconName } from '../src/components/ui';
import { useI18n } from '../src/i18n';
import { colors, radius, type, accents } from '../src/theme';

const ACTIONS: { key: string; icon: IconName; color: string; href: string }[] = [
  { key: 'scan', icon: 'scan-outline', color: accents.vault, href: '/document/new?source=camera' },
  { key: 'upload', icon: 'cloud-upload-outline', color: accents.vault, href: '/document/new?source=file' },
  { key: 'ai', icon: 'sparkles-outline', color: colors.cyan, href: '/assistant' },
  { key: 'reminder', icon: 'notifications-outline', color: accents.reminder, href: '/reminder/edit' },
  { key: 'expense', icon: 'receipt-outline', color: accents.expense, href: '/expense/edit' },
  { key: 'payment', icon: 'repeat-outline', color: accents.money, href: '/payment/edit' },
  { key: 'trip', icon: 'airplane-outline', color: accents.travel, href: '/trip/new' },
];

export default function QuickAdd() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  return (
    <Pressable style={{ flex: 1, backgroundColor: colors.overlay, justifyContent: 'flex-end' }} onPress={() => router.back()} accessibilityLabel={t('common.close')}>
      <Pressable onPress={() => {}} style={{ backgroundColor: colors.navy, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: 20, paddingBottom: insets.bottom + 20, borderWidth: 1, borderColor: colors.border }}>
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 16 }} />
        <Text style={[type.title, { marginBottom: 16 }]}>{t('quick.title')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {ACTIONS.map((a) => (
            <Pressable
              key={a.key}
              accessibilityRole="button"
              onPress={() => {
                router.back();
                setTimeout(() => router.push(a.href as any), 60);
              }}
              style={({ pressed }) => ({ width: '31%', flexGrow: 1, alignItems: 'center', paddingVertical: 16, borderRadius: radius.lg, backgroundColor: pressed ? colors.cardHigh : colors.card, borderWidth: 1, borderColor: colors.border })}
            >
              <IconBadge name={a.icon} color={a.color} bg={`${a.color}1F`} />
              <Text style={[type.small, { color: colors.white, marginTop: 8, textAlign: 'center' }]}>{t(`quick.${a.key}`)}</Text>
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Pressable>
  );
}
