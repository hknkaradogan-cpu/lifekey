import React, { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Screen, Header, Button, Field, DateField, Chips, ToggleRow, Banner } from '../../src/components/ui';
import { useStore } from '../../src/store';
import { friendlyError } from '../../src/lib/errors';
import { useI18n } from '../../src/i18n';
import { maybeShowInterstitial } from '../../src/lib/ads';
import { useReminders } from '../../src/lib/useReminders';
import type { ReminderKind } from '../../src/store/types';
import { colors, radius, space, type } from '../../src/theme';

const KINDS: ReminderKind[] = ['custom', 'task', 'appointment', 'payment', 'subscription', 'insurance', 'document', 'warranty'];
const LEADS = [60, 30, 14, 7, 3, 1];

export default function ReminderEdit() {
  const params = useLocalSearchParams<{ id?: string; sourceId?: string; title?: string }>();
  const { data, remove, prefs, canAdd, limits, isPremium } = useStore();
  const { t } = useI18n();
  const { saveReminder } = useReminders();
  const existing = params.id ? data.reminders.find((r) => r.id === params.id) : undefined;

  const [title, setTitle] = useState(existing?.title ?? (params.title ? decodeURIComponent(params.title) : ''));
  const [kind, setKind] = useState<ReminderKind>(existing?.kind ?? (params.sourceId ? 'document' : 'custom'));
  const [due, setDue] = useState<string | null>(existing?.due_at ?? null);
  const [leads, setLeads] = useState<number[]>(existing?.remind_days_before ?? prefs.default_reminder_days);
  const [shared, setShared] = useState(existing?.shared_with_family ?? false);
  const [done, setDone] = useState(existing?.done ?? false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!existing && !canAdd('reminders'))
    return (
      <Screen>
        <Header title={t('reminder.new')} />
        <Banner tone="warning" text={t('premium.limitReached', { n: limits.reminders })} />
        <Button title={t('premium.upgrade')} onPress={() => router.replace('/premium')} />
        <Text style={[type.small, { marginTop: space.md, textAlign: 'center' }]}>{t('rewards.onlyDocs')}</Text>
      </Screen>
    );

  const onSave = async () => {
    if (!title.trim()) return setErr(t('errors.required'));
    if (!due) return Alert.alert(t('reminder.dateRequired'));
    setBusy(true);
    try {
      await saveReminder({
        ...(existing ?? {}),
        title: title.trim(),
        kind,
        due_at: due,
        remind_days_before: leads,
        shared_with_family: shared,
        done,
        ...(params.sourceId && !existing ? { source_type: 'document' as const, source_id: params.sourceId } : {}),
      });
      if (!prefs.notifications_enabled) Alert.alert(t('reminder.notifOff'));
      maybeShowInterstitial(isPremium);
      router.back();
    } catch (e: any) {
      Alert.alert(t('errors.saveFailed'), friendlyError(t, e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title={existing ? t('reminder.edit') : t('reminder.new')} />
      <Field label={t('reminder.title')} value={title} onChangeText={(v) => { setTitle(v); setErr(null); }} error={err} />
      <Text style={[type.small, { marginBottom: 6 }]}>{t('reminder.kind')}</Text>
      <View style={{ marginBottom: space.md }}>
        <Chips options={KINDS.map((k) => ({ value: k, label: t(`reminderKind.${k}`) }))} value={kind} onChange={setKind} />
      </View>
      <DateField label={t('reminder.due')} value={due} onChange={setDue} optional={false} mode="datetime" />
      <Text style={[type.small, { marginBottom: 6 }]}>{t('reminder.leads')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: space.lg }}>
        {LEADS.map((n) => {
          const on = leads.includes(n);
          return (
            <Pressable key={n} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setLeads(on ? leads.filter((x) => x !== n) : [...leads, n].sort((a, b) => b - a))} style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: on ? colors.electric : colors.border, backgroundColor: on ? 'rgba(38,159,255,0.18)' : colors.navy }}>
              <Text style={{ color: on ? colors.white : colors.muted, fontSize: 13 }}>{t('reminder.daysBefore', { n })}</Text>
            </Pressable>
          );
        })}
      </View>
      <ToggleRow label={t('reminder.shareFamily')} value={shared} onChange={setShared} />
      {existing && <ToggleRow label={t('reminder.done')} value={done} onChange={setDone} />}
      <Button title={t('common.save')} onPress={onSave} loading={busy} style={{ marginTop: space.md }} />
      {existing && (
        <Button
          variant="danger"
          title={t('common.delete')}
          icon="trash-outline"
          style={{ marginTop: space.md }}
          onPress={() =>
            Alert.alert(t('reminder.deleteTitle'), '', [
              { text: t('common.cancel'), style: 'cancel' },
              { text: t('common.delete'), style: 'destructive', onPress: async () => { await remove('reminders', existing.id, existing.title); router.back(); } },
            ])
          }
        />
      )}
    </Screen>
  );
}
