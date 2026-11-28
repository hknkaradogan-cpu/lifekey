import React, { useMemo } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card, IconBadge, IconName, Row, SectionHeader, EmptyState, s as ui, Banner } from '../../src/components/ui';
import { AdSlot } from '../../src/components/AdSlot';
import { useStore } from '../../src/store';
import { useI18n } from '../../src/i18n';
import { buildUpcoming } from '../../src/lib/upcoming';
import { relDays } from '../../src/lib/format';
import { daysUntil } from '../../src/lib/id';
import { colors, space, type, radius, accents } from '../../src/theme';

const QUICK: { key: string; icon: IconName; color: string; href: string }[] = [
  { key: 'scan', icon: 'scan-outline', color: accents.vault, href: '/document/new?source=camera' },
  { key: 'ai', icon: 'sparkles-outline', color: colors.cyan, href: '/assistant' },
  { key: 'reminder', icon: 'notifications-outline', color: accents.reminder, href: '/reminder/edit' },
  { key: 'expense', icon: 'receipt-outline', color: accents.expense, href: '/expense/edit' },
];

export default function Dashboard() {
  const { data, profile, loading, refresh, error } = useStore();
  const { t, formatDate, formatMoney, isRTL } = useI18n();

  const upcoming = useMemo(() => buildUpcoming({ documents: data.documents, payments: data.recurring_payments, reminders: data.reminders, trips: data.trips }, 90).filter((x) => x.days >= 0), [data]);
  const weekTasks = upcoming.filter((x) => x.days <= 7).length;
  const expiringDocs = data.documents.filter((d) => {
    const n = daysUntil(d.expiry_date);
    return n != null && n <= 60;
  }).length;
  const unread = data.notifications.filter((n) => !n.read).length;

  const subs = data.recurring_payments.filter((p) => p.is_subscription && p.active);
  const subTotals = useMemo(() => {
    const f = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 } as const;
    const by: Record<string, number> = {};
    subs.forEach((p) => (by[p.currency] = (by[p.currency] ?? 0) + p.amount * f[p.interval]));
    return Object.entries(by).map(([c, n]) => formatMoney(n, c)).join(' + ');
  }, [subs, formatMoney]);

  const firstName = profile.full_name.split(' ')[0] || t('dash.friend');

  return (
    <SafeAreaView style={ui.screen} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: 40 }} refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={colors.cyan} />} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('settings.language')} hitSlop={10} onPress={() => router.push('/settings')}>
            <Ionicons name="globe-outline" size={24} color={colors.cyan} />
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 14 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('notifications.title')} hitSlop={10} onPress={() => router.push('/notifications')}>
              <Ionicons name="notifications-outline" size={24} color={colors.white} />
              {unread > 0 && <View style={{ position: 'absolute', top: -2, right: -2, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.danger }} />}
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t('ai.title')} hitSlop={10} onPress={() => router.push('/assistant')} style={{ backgroundColor: colors.electric, borderRadius: 8, padding: 3 }}>
              <Ionicons name="sparkles" size={18} color={colors.white} />
            </Pressable>
          </View>
        </View>

        <Text style={[type.hero, { marginTop: space.lg }]}>{t('dash.hello', { name: firstName })} 👋</Text>
        <Text style={[type.small, { color: colors.white, opacity: 0.85, marginTop: 4 }]}>{t('dash.subtitle')}</Text>

        {!!error && <View style={{ marginTop: space.md }}><Banner tone="danger" text={t('errors.offline')} /></View>}

        <Card onPress={() => router.push('/radar')} style={{ marginTop: space.lg, backgroundColor: colors.cardHigh, borderColor: '#24406E' }} accessibilityLabel={t('dash.tasksWeek', { n: weekTasks })}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <Text style={type.title}>{t('dash.tasksCount', { n: weekTasks })}</Text>
              <Text style={[type.small, { color: colors.white, marginTop: 2 }]}>{t('dash.thisWeek')}</Text>
            </View>
            <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.cyan, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="checkmark" size={26} color={colors.midnight} />
            </View>
          </View>
          <View style={{ alignSelf: 'flex-end', marginTop: 12, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.navy, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill }}>
            <Text style={{ color: colors.white, fontSize: 12, fontWeight: '600' }}>{t('common.viewAll')} </Text>
            <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={12} color={colors.white} />
          </View>
        </Card>

        <SectionHeader title={t('dash.upcoming')} action={t('common.seeAll')} onAction={() => router.push('/radar')} />
        {upcoming.length === 0 ? (
          <Card>
            <EmptyState icon="calendar-outline" title={t('dash.nothingUpcoming')} body={t('dash.nothingUpcomingBody')} />
          </Card>
        ) : (
          upcoming.slice(0, 3).map((u) => (
            <Row key={u.key} icon={u.icon} iconColor={u.color} title={u.title} subtitle={`${t(`upcoming.${u.kind}`)} · ${relDays(t, u.days)}`} meta={`(${formatDate(u.date)})`} onPress={() => router.push(u.route as any)} />
          ))
        )}

        <SectionHeader title={t('dash.quickActions')} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {QUICK.map((q) => (
            <Pressable key={q.key} accessibilityRole="button" onPress={() => router.push(q.href as any)} style={({ pressed }) => ({ flex: 1, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 4, borderRadius: radius.lg, backgroundColor: pressed ? colors.cardHigh : colors.card, borderWidth: 1, borderColor: colors.border })}>
              <IconBadge name={q.icon} color={q.color} size={40} bg={`${q.color}1F`} />
              <Text style={{ color: colors.white, fontSize: 11, marginTop: 8, textAlign: 'center', fontWeight: '500' }} numberOfLines={2}>{t(`quick.${q.key}`)}</Text>
            </Pressable>
          ))}
        </View>

        <SectionHeader title={t('dash.overview')} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Card onPress={() => router.push('/money')} style={{ flex: 1 }} accessibilityLabel={t('money.title')}>
            <Ionicons name="repeat-outline" size={20} color={accents.money} />
            <Text style={[type.small, { marginTop: 8 }]}>{t('dash.subscriptions')}</Text>
            <Text style={[type.section, { marginTop: 2 }]} numberOfLines={1} adjustsFontSizeToFit>{subs.length ? subTotals : '—'}</Text>
            <Text style={type.tiny}>{t('dash.perMonth', { n: subs.length })}</Text>
          </Card>
          <Card onPress={() => router.push({ pathname: '/vault' })} style={{ flex: 1 }} accessibilityLabel={t('vault.title')}>
            <Ionicons name="document-text-outline" size={20} color={accents.vault} />
            <Text style={[type.small, { marginTop: 8 }]}>{t('dash.documents')}</Text>
            <Text style={[type.section, { marginTop: 2 }]}>{data.documents.length}</Text>
            <Text style={[type.tiny, expiringDocs > 0 && { color: colors.warning }]}>{t('dash.expiringSoon', { n: expiringDocs })}</Text>
          </Card>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <Card onPress={() => router.push('/travel')} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityLabel={t('travel.title')}>
            <Ionicons name="airplane-outline" size={20} color={colors.cyan} />
            <Text style={[type.body, { fontWeight: '600' }]}>{t('travel.title')}</Text>
          </Card>
          <Card onPress={() => router.push('/family')} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityLabel={t('family.title')}>
            <Ionicons name="people-outline" size={20} color={colors.cyan} />
            <Text style={[type.body, { fontWeight: '600' }]}>{t('family.title')}</Text>
          </Card>
        </View>

        <Card onPress={() => router.push('/assistant')} style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center' }} accessibilityLabel={t('ai.title')}>
          <IconBadge name="sparkles" color={colors.cyan} />
          <View style={{ flex: 1, marginHorizontal: space.md }}>
            <Text style={[type.body, { fontWeight: '700' }]}>{t('dash.askTitle')}</Text>
            <Text style={type.small}>{t('dash.askBody')}</Text>
          </View>
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.muted} />
        </Card>

        <AdSlot placement="dashboard" />

        <SectionHeader title={t('dash.recent')} />
        {data.user_activity.length === 0 ? (
          <Text style={type.small}>{t('dash.noActivity')}</Text>
        ) : (
          data.user_activity.slice(0, 5).map((a) => (
            <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 10 }}>
              <Ionicons name={a.action === 'deleted' ? 'trash-outline' : a.action === 'created' ? 'add-circle-outline' : 'create-outline'} size={18} color={colors.muted} />
              <Text style={[type.small, { color: colors.white, flex: 1 }]} numberOfLines={1}>
                {t(`activity.${a.action}`)} · {a.label}
              </Text>
              <Text style={type.tiny}>{formatDate(a.created_at, { day: 'numeric', month: 'short' })}</Text>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
