import React, { useEffect, useMemo } from 'react';
import { Pressable, Text } from 'react-native';
import { router } from 'expo-router';
import { Screen, Header, Row, EmptyState, SectionHeader } from '../src/components/ui';
import { useStore } from '../src/store';
import { useI18n } from '../src/i18n';
import { buildUpcoming } from '../src/lib/upcoming';
import { relDays } from '../src/lib/format';
import { nowISO } from '../src/lib/id';
import { colors, type } from '../src/theme';

/**
 * Notification Center: alerts derived from the user's records (due within 7 days
 * or overdue) plus stored notifications. Alerts are written once per item and
 * due date, so revisiting the screen never creates duplicates.
 */
export default function NotificationCenter() {
  const { data, save, remove } = useStore();
  const { t, formatDate } = useI18n();
  const alerts = useMemo(() => buildUpcoming({ documents: data.documents, payments: data.recurring_payments, reminders: data.reminders, trips: data.trips }, 7), [data]);

  useEffect(() => {
    (async () => {
      const existing = new Set(data.notifications.map((n) => n.link));
      for (const a of alerts) {
        const link = `${a.route}#${a.date.slice(0, 10)}`;
        if (existing.has(link)) continue;
        await save('notifications', { title: a.title, body: `${t(`upcoming.${a.kind}`)} · ${formatDate(a.date)}`, read: false, link });
      }
    })().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alerts.length]);

  const list = [...data.notifications].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const unread = list.filter((n) => !n.read);

  const markAll = async () => {
    for (const n of unread) await save('notifications', { id: n.id, read: true, updated_at: nowISO() });
  };

  return (
    <Screen>
      <Header title={t('notifications.title')} right={unread.length > 0 ? <Pressable accessibilityRole="button" onPress={markAll} hitSlop={10}><Text style={{ color: colors.cyan, fontWeight: '600' }}>{t('notifications.markAll')}</Text></Pressable> : undefined} />
      {alerts.length > 0 && <SectionHeader title={t('notifications.dueSoon')} />}
      {alerts.map((a) => (
        <Row key={a.key} icon={a.icon} iconColor={a.color} title={a.title} subtitle={relDays(t, a.days)} meta={formatDate(a.date)} onPress={() => router.push(a.route as any)} />
      ))}
      <SectionHeader title={t('notifications.history')} />
      {list.length === 0 ? (
        <EmptyState icon="notifications-off-outline" title={t('notifications.empty')} />
      ) : (
        list.slice(0, 100).map((n) => (
          <Row
            key={n.id}
            icon={n.read ? 'mail-open-outline' : 'mail-unread-outline'}
            iconColor={n.read ? colors.faint : colors.cyan}
            title={n.title}
            subtitle={n.body}
            meta={formatDate(n.created_at)}
            onPress={async () => {
              if (!n.read) await save('notifications', { id: n.id, read: true });
              if (n.link) router.push(n.link.split('#')[0] as any);
            }}
            right={
              <Pressable accessibilityRole="button" accessibilityLabel={t('common.delete')} hitSlop={10} onPress={() => remove('notifications', n.id)}>
                <Text style={[type.tiny, { fontSize: 18 }]}>×</Text>
              </Pressable>
            }
          />
        ))
      )}
    </Screen>
  );
}
