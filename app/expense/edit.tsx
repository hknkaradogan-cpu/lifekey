import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Screen, Header, Button, Field, DateField, Chips } from '../../src/components/ui';
import { useStore } from '../../src/store';
import { friendlyError } from '../../src/lib/errors';
import { useI18n } from '../../src/i18n';
import { maybeShowInterstitial } from '../../src/lib/ads';
import { CURRENCIES } from '../../src/lib/categories';
import { todayISO } from '../../src/lib/id';
import { EXPENSE_CATEGORIES, ExpenseCategory } from '../../src/store/types';
import { space, type } from '../../src/theme';

export default function ExpenseEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, save, remove, prefs, isPremium } = useStore();
  const { t } = useI18n();
  const existing = id ? data.expenses.find((e) => e.id === id) : undefined;
  const [title, setTitle] = useState(existing?.title ?? '');
  const [amount, setAmount] = useState(existing ? String(existing.amount) : '');
  const [currency, setCurrency] = useState(existing?.currency ?? prefs.currency);
  const [category, setCategory] = useState<ExpenseCategory>(existing?.category ?? 'food');
  const [date, setDate] = useState<string | null>(existing?.spent_on ?? todayISO());
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const onSave = async () => {
    const amt = Number(amount.replace(',', '.'));
    const e: Record<string, string> = {};
    if (!title.trim()) e.title = t('errors.required');
    if (!amount || isNaN(amt) || amt <= 0) e.amount = t('errors.invalidAmount');
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await save('expenses', { id: existing?.id, title: title.trim(), amount: amt, currency, category, spent_on: date ?? todayISO(), payment_id: existing?.payment_id ?? null }, title.trim());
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
      <Header title={existing ? t('money.editExpense') : t('money.addExpense')} />
      <Field label={t('money.expenseTitle')} value={title} onChangeText={setTitle} error={errors.title} />
      <Field label={t('doc.amount')} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" error={errors.amount} />
      <Text style={[type.small, { marginBottom: 6 }]}>{t('common.currency')}</Text>
      <View style={{ marginBottom: space.md }}>
        <Chips options={CURRENCIES.map((c) => ({ value: c, label: c }))} value={currency} onChange={setCurrency} />
      </View>
      <Text style={[type.small, { marginBottom: 6 }]}>{t('money.category')}</Text>
      <View style={{ marginBottom: space.md }}>
        <Chips options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: t(`expenseCat.${c}`) }))} value={category} onChange={setCategory} />
      </View>
      <DateField label={t('money.date')} value={date} onChange={setDate} optional={false} />
      <Button title={t('common.save')} onPress={onSave} loading={busy} style={{ marginTop: space.md }} />
      {existing && (
        <Button variant="danger" icon="trash-outline" title={t('common.delete')} style={{ marginTop: space.md }} onPress={async () => { await remove('expenses', existing.id, existing.title); router.back(); }} />
      )}
    </Screen>
  );
}
