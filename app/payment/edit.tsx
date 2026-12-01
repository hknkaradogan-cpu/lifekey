import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Screen, Header, Button, Field, DateField, Chips, ToggleRow, Banner } from '../../src/components/ui';
import { useStore } from '../../src/store';
import { friendlyError } from '../../src/lib/errors';
import { useI18n } from '../../src/i18n';
import { maybeShowInterstitial } from '../../src/lib/ads';
import { useReminders } from '../../src/lib/useReminders';
import { CURRENCIES } from '../../src/lib/categories';
import type { PaymentInterval } from '../../src/store/types';
import { space, type } from '../../src/theme';

const INTERVALS: PaymentInterval[] = ['weekly', 'monthly', 'quarterly', 'yearly'];

export default function PaymentEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, save, remove, prefs, canAdd, limits, isPremium } = useStore();
  const { t } = useI18n();
  const { syncLinkedReminder, removeLinked } = useReminders();
  const existing = id ? data.recurring_payments.find((p) => p.id === id) : undefined;

  const [name, setName] = useState(existing?.name ?? '');
  const [amount, setAmount] = useState(existing ? String(existing.amount) : '');
  const [currency, setCurrency] = useState(existing?.currency ?? prefs.currency);
  const [interval, setInterval] = useState<PaymentInterval>(existing?.interval ?? 'monthly');
  const [nextDue, setNextDue] = useState<string | null>(existing?.next_due ?? null);
  const [isSub, setIsSub] = useState(existing?.is_subscription ?? true);
  const [active, setActive] = useState(existing?.active ?? true);
  const [remind, setRemind] = useState(existing ? data.reminders.some((r) => r.source_id === existing.id) : true);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (!existing && !canAdd('recurring_payments'))
    return (
      <Screen>
        <Header title={t('money.addPayment')} />
        <Banner tone="warning" text={t('premium.limitReached', { n: limits.recurring_payments })} />
        <Button title={t('premium.upgrade')} onPress={() => router.replace('/premium')} />
        <Text style={[type.small, { marginTop: space.md, textAlign: 'center' }]}>{t('rewards.onlyDocs')}</Text>
      </Screen>
    );

  const onSave = async () => {
    const e: Record<string, string> = {};
    const amt = Number(amount.replace(',', '.'));
    if (!name.trim()) e.name = t('errors.required');
    if (!amount || isNaN(amt) || amt < 0) e.amount = t('errors.invalidAmount');
    setErrors(e);
    if (Object.keys(e).length) return;
    if (!nextDue) return Alert.alert(t('money.dueRequired'));
    setBusy(true);
    try {
      const p = await save('recurring_payments', { id: existing?.id, name: name.trim(), amount: amt, currency, interval, next_due: nextDue, is_subscription: isSub, active, category: isSub ? 'subscription' : 'bill' }, name.trim());
      await syncLinkedReminder({ source_type: 'payment', source_id: p.id, kind: isSub ? 'subscription' : 'payment', title: t(isSub ? 'reminder.subRenews' : 'reminder.paymentDue', { name: p.name }), date: remind && active ? p.next_due : null });
      maybeShowInterstitial(isPremium);
      router.back();
    } catch (err: any) {
      Alert.alert(t('errors.saveFailed'), friendlyError(t, err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title={existing ? t('money.editPayment') : t('money.addPayment')} />
      <Field label={t('money.name')} value={name} onChangeText={setName} error={errors.name} placeholder="Netflix, Rent, Internet…" />
      <Field label={t('doc.amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" error={errors.amount} />
      <Text style={[type.small, { marginBottom: 6 }]}>{t('common.currency')}</Text>
      <View style={{ marginBottom: space.md }}>
        <Chips options={CURRENCIES.map((c) => ({ value: c, label: c }))} value={currency} onChange={setCurrency} />
      </View>
      <Text style={[type.small, { marginBottom: 6 }]}>{t('money.repeats')}</Text>
      <View style={{ marginBottom: space.md }}>
        <Chips options={INTERVALS.map((i) => ({ value: i, label: t(`money.interval.${i}`) }))} value={interval} onChange={setInterval} />
      </View>
      <DateField label={t('money.nextDue')} value={nextDue} onChange={setNextDue} optional={false} />
      <ToggleRow label={t('money.isSubscription')} value={isSub} onChange={setIsSub} />
      <ToggleRow label={t('money.remindMe')} value={remind} onChange={setRemind} />
      <ToggleRow label={t('money.active')} hint={t('money.activeHint')} value={active} onChange={setActive} />
      <Button title={t('common.save')} onPress={onSave} loading={busy} style={{ marginTop: space.md }} />
      {existing && (
        <Button
          variant="danger"
          icon="trash-outline"
          title={t('common.delete')}
          style={{ marginTop: space.md }}
          onPress={() =>
            Alert.alert(t('money.deleteTitle'), '', [
              { text: t('common.cancel'), style: 'cancel' },
              { text: t('common.delete'), style: 'destructive', onPress: async () => { await removeLinked(existing.id); await remove('recurring_payments', existing.id, existing.name); router.back(); } },
            ])
          }
        />
      )}
    </Screen>
  );
}
