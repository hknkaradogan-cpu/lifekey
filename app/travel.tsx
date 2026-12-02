import { AdSlot } from '../src/components/AdSlot';
import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Defs, LinearGradient, Stop, Rect, Path, Circle } from 'react-native-svg';
import { Screen, Header, Card, Button, Row, SectionHeader, EmptyState } from '../src/components/ui';
import { useStore } from '../src/store';
import { useI18n } from '../src/i18n';
import { daysUntil } from '../src/lib/id';
import { relDays } from '../src/lib/format';
import { tripChecks } from '../src/lib/travel';
import { colors, space, type, radius } from '../src/theme';

function Hero({ text }: { text: string }) {
  return (
    <View style={{ height: 170, borderRadius: radius.xl, overflow: 'hidden', marginBottom: -36 }}>
      <Svg width="100%" height="100%" viewBox="0 0 360 170" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#1B4F8F" />
            <Stop offset="1" stopColor="#0B1A33" />
          </LinearGradient>
        </Defs>
        <Rect width="360" height="170" fill="url(#sky)" />
        <Circle cx="300" cy="40" r="26" fill="#42D6FF" opacity="0.18" />
        <Path d="M0 130 L60 95 L110 125 L170 80 L230 120 L290 90 L360 125 L360 170 L0 170 Z" fill="#132A4D" />
        <Path d="M170 80 L185 92 L160 92 Z M290 90 L303 100 L280 100 Z" fill="#DCEBFF" opacity="0.8" />
        <Path d="M120 70 L250 38 L262 42 L150 78 Z M190 58 L215 30 L226 33 L210 62 Z M180 66 L196 86 L188 88 L170 70 Z" fill="#EAF4FF" />
      </Svg>
      <Text style={[type.title, { position: 'absolute', left: 16, bottom: 48, right: 16 }]}>{text}</Text>
    </View>
  );
}

export default function Travel() {
  const { data } = useStore();
  const { t, formatDate } = useI18n();
  const trips = [...data.trips].sort((a, b) => a.depart_date.localeCompare(b.depart_date));
  const next = trips.find((x) => (daysUntil(x.return_date ?? x.depart_date) ?? -1) >= 0);
  const checks = next ? tripChecks(next, data.documents, t) : [];

  return (
    <Screen>
      <Header title={t('travel.title')} right={<Pressable accessibilityRole="button" accessibilityLabel={t('travel.newTrip')} hitSlop={10} onPress={() => router.push('/trip/new')}><Ionicons name="add-circle-outline" size={26} color={colors.cyan} /></Pressable>} />
      <Hero text={t('travel.hero')} />
      {next ? (
        <>
          <Card style={{ marginHorizontal: space.md }}>
            <Text style={[type.section, { marginBottom: 2 }]}>{next.destination}</Text>
            <Text style={[type.small, { marginBottom: space.md }]}>{formatDate(next.depart_date)} · {relDays(t, daysUntil(next.depart_date) ?? 0)}</Text>
            {checks.map((c) => (
              <View key={c.key} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 9 }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ok ? colors.success : c.warn ? colors.warning : colors.cardHigh }}>
                  <Ionicons name={c.ok ? 'checkmark' : c.warn ? 'alert' : 'help'} size={20} color={c.ok || c.warn ? colors.midnight : colors.muted} />
                </View>
                <View style={{ flex: 1, marginStart: space.md }}>
                  <Text style={[type.body, { fontWeight: '600' }]}>{c.label}</Text>
                  <Text style={{ color: c.ok ? colors.success : c.warn ? colors.warning : colors.muted, fontSize: 13, marginTop: 2 }}>{c.detail}</Text>
                </View>
              </View>
            ))}
          </Card>
          <Button title={t('travel.viewChecklist')} onPress={() => router.push(`/trip/${next.id}`)} style={{ marginTop: space.lg }} />
        </>
      ) : (
        <Card style={{ marginHorizontal: space.md }}>
          <EmptyState icon="airplane-outline" title={t('travel.noTrips')} body={t('travel.noTripsBody')} action={t('travel.newTrip')} onAction={() => router.push('/trip/new')} />
        </Card>
      )}
      <AdSlot placement="travel" />
      {trips.length > 0 && <SectionHeader title={t('travel.allTrips')} />}
      {trips.map((x) => (
        <Row key={x.id} icon="airplane-outline" title={x.destination} subtitle={formatDate(x.depart_date) + (x.return_date ? ` – ${formatDate(x.return_date)}` : '')} meta={t('travel.checklistProgress', { done: x.checklist.filter((c) => c.done).length, total: x.checklist.length })} onPress={() => router.push(`/trip/${x.id}`)} />
      ))}
    </Screen>
  );
}
