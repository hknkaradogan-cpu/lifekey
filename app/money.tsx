import React, { useMemo, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Rect } from 'react-native-svg';
import { Screen, Header, Card, Chips, Row, SectionHeader, EmptyState, Button, IconBadge } from '../src/components/ui';
import { AdSlot } from '../src/components/AdSlot';
import { useStore } from '../src/store';
import { useI18n } from '../src/i18n';
import { addInterval, daysUntil, parseDate, todayISO } from '../src/lib/id';
import { relDays } from '../src/lib/format';
import { EXPENSE_CATEGORIES, PaymentRecord } from '../src/store/types';
import { colors, space, type, radius, accents } from '../src/theme';

type Tab = 'overview' | 'subscriptions' | 'expenses';
const monthKey = (iso: string) => iso.slice(0, 7);

export default function Money() {
  const { data, prefs, save } = useStore();
  const { t, formatMoney, formatDate, locale, isRTL } = useI18n();
  const [tab, setTab] = useState<Tab>('overview');
  const [month, setMonth] = useState(monthKey(todayISO()));
  const cur = prefs.currency;

  const months = useMemo(() => {
    const out: string[] = [];
    const d = new Date();
    d.setDate(1);
    for (let i = 5; i >= 0; i--) {
      const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
      out.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`);
    }
    return out;
  }, []);

  const totalsByMonth = useMemo(() => {
    const m: Record<string, number> = {};
    data.expenses.filter((e) => e.currency === cur).forEach((e) => (m[monthKey(e.spent_on)] = (m[monthKey(e.spent_on)] ?? 0) + e.amount));
    return m;
  }, [data.expenses, cur]);

  const thisMonth = totalsByMonth[months[5]] ?? 0;
  const lastMonth = totalsByMonth[months[4]] ?? 0;
  const change = lastMonth > 0 ? Math.round(((thisMonth - lastMonth) / lastMonth) * 100) : null;
  const otherCurrencies = Array.from(new Set(data.expenses.filter((e) => e.currency !== cur && monthKey(e.spent_on) === months[5]).map((e) => e.currency)));
  const maxBar = Math.max(1, ...months.map((m) => totalsByMonth[m] ?? 0));

  const payments = [...data.recurring_payments].filter((p) => p.active).sort((a, b) => a.next_due.localeCompare(b.next_due));
  const subs = data.recurring_payments.filter((p) => p.is_subscription);
  const monthExpenses = data.expenses.filter((e) => monthKey(e.spent_on) === month).sort((a, b) => b.spent_on.localeCompare(a.spent_on));
  const byCat = useMemo(() => {
    const m: Record<string, Record<string, number>> = {};
    monthExpenses.forEach((e) => {
      m[e.category] = m[e.category] ?? {};
      m[e.category][e.currency] = (m[e.category][e.currency] ?? 0) + e.amount;
    });
    return m;
  }, [monthExpenses]);

  const recordPaid = (p: PaymentRecord) =>
    Alert.alert(t('money.recordPaidTitle'), t('money.recordPaidBody', { name: p.name, amount: formatMoney(p.amount, p.currency) }), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('money.recordPaid'),
        onPress: async () => {
          await save('expenses', { title: p.name, amount: p.amount, currency: p.currency, category: p.is_subscription ? 'entertainment' : 'bills', spent_on: todayISO(), payment_id: p.id }, p.name);
          await save('recurring_payments', { id: p.id, next_due: addInterval(p.next_due, p.interval) });
        },
      },
    ]);

  const paymentRow = (p: PaymentRecord) => {
    const n = daysUntil(p.next_due) ?? 0;
    return (
      <Row
        key={p.id}
        icon={p.is_subscription ? 'repeat-outline' : 'card-outline'}
        iconColor={accents.money}
        title={p.name}
        subtitle={`${formatDate(p.next_due)} · ${relDays(t, n)}`}
        meta={t(`money.interval.${p.interval}`)}
        onPress={() => router.push(`/payment/edit?id=${p.id}`)}
        right={
          <View style={{ alignItems: 'flex-end', gap: 6 }}>
            <Text style={[type.body, { fontWeight: '700' }]}>{formatMoney(p.amount, p.currency)}</Text>
            {p.active && (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => recordPaid(p)}>
                <Text style={{ color: colors.cyan, fontSize: 12, fontWeight: '600' }}>{t('money.markPaid')}</Text>
              </Pressable>
            )}
          </View>
        }
      />
    );
  };

  return (
    <Screen>
      <Header title={t('money.title')} right={<Pressable accessibilityRole="button" accessibilityLabel={t('money.addPayment')} hitSlop={10} onPress={() => router.push(tab === 'expenses' ? '/expense/edit' : '/payment/edit')}><Ionicons name="add-circle-outline" size={26} color={colors.cyan} /></Pressable>} />
      <Chips<Tab> options={(['overview', 'subscriptions', 'expenses'] as Tab[]).map((v) => ({ value: v, label: t(`money.tab.${v}`) }))} value={tab} onChange={setTab} />
      <View style={{ height: space.md }} />

      {tab === 'overview' && (
        <>
          <Card style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <Text style={[type.body, { fontWeight: '600' }]}>{t('money.monthlySpending')}</Text>
              <Text style={[type.hero, { marginTop: 6 }]} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(thisMonth, cur)}</Text>
              {change != null && (
                <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                  <Ionicons name={change >= 0 ? 'arrow-up' : 'arrow-down'} size={14} color={change >= 0 ? colors.warning : colors.success} />
                  <Text style={{ color: change >= 0 ? colors.warning : colors.success, fontSize: 13, marginStart: 4 }}>{`${change >= 0 ? '+' : ''}${change}% ${t('money.vsLast')}`}</Text>
                </View>
              )}
              {otherCurrencies.length > 0 && <Text style={[type.tiny, { marginTop: 4 }]}>{t('money.otherCurrencies', { list: otherCurrencies.join(', ') })}</Text>}
            </View>
            <Svg width={120} height={70} accessibilityLabel={t('money.chart')}>
              {months.map((m, i) => {
                const h = Math.max(4, ((totalsByMonth[m] ?? 0) / maxBar) * 66);
                return <Rect key={m} x={i * 20 + 2} y={70 - h} width={13} height={h} rx={3} fill={i === 5 ? colors.cyan : colors.electric} opacity={0.4 + i * 0.12} />;
              })}
            </Svg>
          </Card>

          <SectionHeader title={t('money.upcomingPayments')} action={t('common.seeAll')} onAction={() => setTab('subscriptions')} />
          {payments.length ? payments.slice(0, 4).map(paymentRow) : <EmptyState icon="card-outline" title={t('money.noPayments')} action={t('money.addPayment')} onAction={() => router.push('/payment/edit')} />}

          <Card onPress={() => router.push('/expense/edit')} style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md }} accessibilityLabel={t('money.trackTitle')}>
            <IconBadge name="bar-chart" color={colors.electric} />
            <View style={{ flex: 1, marginHorizontal: space.md }}>
              <Text style={[type.body, { fontWeight: '700' }]}>{t('money.trackTitle')}</Text>
              <Text style={type.small}>{t('money.trackSub')}</Text>
            </View>
            <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.muted} />
          </Card>
          <AdSlot placement="money" />
        </>
      )}

      {tab === 'subscriptions' && (
        <>
          <Text style={[type.small, { marginBottom: space.md }]}>{t('money.paidNote')}</Text>
          {data.recurring_payments.length ? [...data.recurring_payments].sort((a, b) => a.next_due.localeCompare(b.next_due)).map(paymentRow) : <EmptyState icon="repeat-outline" title={t('money.noSubs')} body={t('money.noSubsBody')} />}
          <Text style={[type.tiny, { marginTop: space.sm }]}>{t('money.subsCount', { n: subs.length })}</Text>
          <Button variant="secondary" icon="add" title={t('money.addPayment')} onPress={() => router.push('/payment/edit')} style={{ marginTop: space.md }} />
        </>
      )}

      {tab === 'expenses' && (
        <>
          <Chips options={months.map((m) => ({ value: m, label: parseDate(`${m}-01`).toLocaleDateString(locale, { month: 'short', year: '2-digit' }) }))} value={month} onChange={setMonth} />
          <Card style={{ marginTop: space.md }}>
            <Text style={[type.section, { marginBottom: space.sm }]}>{t('money.report')}</Text>
            {Object.keys(byCat).length === 0 ? (
              <Text style={type.small}>{t('money.noExpensesMonth')}</Text>
            ) : (
              EXPENSE_CATEGORIES.filter((c) => byCat[c]).map((c) => (
                <View key={c} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
                  <Text style={type.body}>{t(`expenseCat.${c}`)}</Text>
                  <Text style={[type.body, { fontWeight: '600' }]}>{Object.entries(byCat[c]).map(([cc, n]) => formatMoney(n, cc)).join(' + ')}</Text>
                </View>
              ))
            )}
          </Card>
          <SectionHeader title={t('money.history')} />
          {monthExpenses.map((e) => (
            <Row key={e.id} icon="receipt-outline" iconColor={accents.expense} title={e.title} subtitle={t(`expenseCat.${e.category}`)} meta={formatDate(e.spent_on)} onPress={() => router.push(`/expense/edit?id=${e.id}`)} right={<Text style={[type.body, { fontWeight: '700' }]}>{formatMoney(e.amount, e.currency)}</Text>} />
          ))}
          <Button variant="secondary" icon="add" title={t('money.addExpense')} onPress={() => router.push('/expense/edit')} style={{ marginTop: space.md, borderRadius: radius.pill }} />
        </>
      )}
    </Screen>
  );
}
