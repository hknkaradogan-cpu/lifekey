import { AdSlot } from '../../src/components/AdSlot';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Defs, RadialGradient, Stop, Line } from 'react-native-svg';
import { Screen, Header, Row, Chips, EmptyState, Button } from '../../src/components/ui';
import { useStore } from '../../src/store';
import { useI18n } from '../../src/i18n';
import { buildUpcoming, kindMeta } from '../../src/lib/upcoming';
import { useReminders } from '../../src/lib/useReminders';
import { relDays } from '../../src/lib/format';
import { colors, space, type } from '../../src/theme';

type Filter = 'upcoming' | 'overdue' | 'done';

function RadarGraphic() {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 2400, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', height: 200, marginTop: 4 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={200} height={200}>
        <Defs>
          <RadialGradient id="rg" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#42D6FF" stopOpacity="0.35" />
            <Stop offset="1" stopColor="#080E1B" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={100} cy={100} r={98} fill="url(#rg)" />
        {[96, 70, 44].map((r) => (
          <Circle key={r} cx={100} cy={100} r={r} stroke="#42D6FF" strokeOpacity={0.45} strokeWidth={1.2} fill="none" />
        ))}
        <Line x1={4} y1={100} x2={196} y2={100} stroke="#42D6FF" strokeOpacity={0.25} />
        <Line x1={100} y1={4} x2={100} y2={196} stroke="#42D6FF" strokeOpacity={0.25} />
      </Svg>
      <Animated.View style={{ position: 'absolute', width: 90, height: 90, borderRadius: 45, borderWidth: 2, borderColor: colors.cyan, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.6, 2.1] }) }] }} />
      <View style={{ position: 'absolute' }}>
        <Ionicons name="notifications" size={44} color={colors.cyan} />
      </View>
    </View>
  );
}

export default function Radar() {
  const { data } = useStore();
  const { t, formatDate } = useI18n();
  const { toggleDone } = useReminders();
  const [filter, setFilter] = useState<Filter>('upcoming');

  const items = useMemo(() => buildUpcoming({ documents: data.documents, payments: data.recurring_payments, reminders: data.reminders, trips: data.trips }), [data]);
  const upcoming = items.filter((i) => i.days >= 0);
  const overdue = items.filter((i) => i.days < 0);
  const done = data.reminders.filter((r) => r.done).slice(0, 50);
  const important = upcoming.filter((i) => i.days <= 30).length;

  return (
    <Screen>
      <Header title={t('radar.title')} back={false} icon="radio-outline" right={<Pressable accessibilityRole="button" accessibilityLabel={t('reminder.new')} hitSlop={10} onPress={() => router.push('/reminder/edit')}><Ionicons name="add-circle-outline" size={26} color={colors.cyan} /></Pressable>} />
      <RadarGraphic />
      <Text style={[type.title, { textAlign: 'center', marginTop: space.sm }]}>{t('radar.important', { n: important })}</Text>
      <Text style={[type.body, { textAlign: 'center', color: colors.muted, marginTop: 4, marginBottom: space.lg }]}>{t('radar.dontForget')}</Text>
      <Chips<Filter>
        options={[
          { value: 'upcoming', label: `${t('radar.upcoming')} (${upcoming.length})` },
          { value: 'overdue', label: `${t('radar.overdue')} (${overdue.length})` },
          { value: 'done', label: t('radar.done') },
        ]}
        value={filter}
        onChange={setFilter}
      />
      <View style={{ height: space.md }} />
      {filter !== 'done' &&
        (filter === 'upcoming' ? upcoming : overdue).map((u) => (
          <Row
            key={u.key}
            icon={u.icon}
            iconColor={u.color}
            title={u.title}
            subtitle={`${t(`upcoming.${u.kind}`)} · ${relDays(t, u.days)}`}
            meta={`(${formatDate(u.date)})`}
            onPress={() => router.push(u.route as any)}
            right={
              u.reminder ? (
                <Pressable accessibilityRole="checkbox" accessibilityLabel={t('radar.markDone')} hitSlop={10} onPress={() => toggleDone(u.reminder!)}>
                  <Ionicons name="ellipse-outline" size={26} color={colors.muted} />
                </Pressable>
              ) : undefined
            }
          />
        ))}
      {filter === 'done' &&
        done.map((r) => (
          <Row
            key={r.id}
            icon={kindMeta(r.kind).icon}
            iconColor={colors.faint}
            title={r.title}
            meta={formatDate(r.due_at)}
            onPress={() => router.push(`/reminder/edit?id=${r.id}`)}
            right={
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: true }} hitSlop={10} onPress={() => toggleDone(r)}>
                <Ionicons name="checkmark-circle" size={26} color={colors.success} />
              </Pressable>
            }
          />
        ))}
      {((filter === 'upcoming' && !upcoming.length) || (filter === 'overdue' && !overdue.length) || (filter === 'done' && !done.length)) && (
        <EmptyState icon="notifications-off-outline" title={t(`radar.empty.${filter}`)} />
      )}
      <Button variant="secondary" icon="add" title={t('reminder.new')} onPress={() => router.push('/reminder/edit')} style={{ marginTop: space.md }} />
      <AdSlot placement="radar" />    </Screen>
  );
}
