import React, { useState } from 'react';
import { Alert, Linking, Pressable, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Header, Button, Field, DateField, Card, Chips, SectionHeader, Banner } from '../../src/components/ui';
import { useStore } from '../../src/store';
import { friendlyError } from '../../src/lib/errors';
import { useI18n } from '../../src/i18n';
import { useReminders } from '../../src/lib/useReminders';
import { DEFAULT_CHECKLIST_KEYS, OFFICIAL_SOURCES, tripChecks } from '../../src/lib/travel';
import { isValidISODate, todayISO, uuid } from '../../src/lib/id';
import type { ChecklistItem } from '../../src/store/types';
import { colors, radius, space, type } from '../../src/theme';

export default function TripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const { data, save, remove } = useStore();
  const { t, formatDate, isRTL } = useI18n();
  const { syncLinkedReminder, removeLinked } = useReminders();
  const trip = isNew ? undefined : data.trips.find((x) => x.id === id);

  const [editing, setEditing] = useState(isNew);
  const [destination, setDestination] = useState(trip?.destination ?? '');
  const [depart, setDepart] = useState<string | null>(trip?.depart_date ?? null);
  const [ret, setRet] = useState<string | null>(trip?.return_date ?? null);
  const [passportId, setPassportId] = useState<string>(trip?.passport_doc_id ?? data.documents.find((d) => d.category === 'passport')?.id ?? '');
  const [insuranceId, setInsuranceId] = useState<string>(trip?.insurance_doc_id ?? '');
  const [sourceUrl, setSourceUrl] = useState(trip?.requirements_source_url ?? '');
  const [newItem, setNewItem] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const saveTrip = async () => {
    if (!destination.trim()) return setErr(t('errors.required'));
    if (!depart) return Alert.alert(t('travel.departRequired'));
    if (ret && ret < depart) return Alert.alert(t('travel.returnBeforeDepart'));
    setBusy(true);
    try {
      const checklist: ChecklistItem[] = trip?.checklist ?? DEFAULT_CHECKLIST_KEYS.map((k) => ({ id: uuid(), label: t(`travel.check.${k}`), done: false }));
      const saved = await save('trips', { id: trip?.id, destination: destination.trim(), depart_date: depart, return_date: ret, passport_doc_id: passportId || null, insurance_doc_id: insuranceId || null, visa_doc_id: trip?.visa_doc_id ?? null, requirements_source_url: trip?.requirements_source_url ?? null, requirements_verified_on: trip?.requirements_verified_on ?? null, checklist }, destination.trim());
      await syncLinkedReminder({ source_type: 'trip', source_id: saved.id, kind: 'appointment', title: t('reminder.tripDeparts', { dest: saved.destination }), date: saved.depart_date });
      if (isNew) router.replace(`/trip/${saved.id}`);
      else setEditing(false);
    } catch (e: any) {
      Alert.alert(t('errors.saveFailed'), friendlyError(t, e));
    } finally {
      setBusy(false);
    }
  };

  if (!isNew && !trip)
    return (
      <Screen>
        <Header title={t('travel.title')} />
        <Banner text={t('travel.notFound')} />
      </Screen>
    );

  if (editing)
    return (
      <Screen>
        <Header title={isNew ? t('travel.newTrip') : t('common.edit')} />
        <Field label={t('travel.destination')} value={destination} onChangeText={(v) => { setDestination(v); setErr(null); }} error={err} placeholder="Berlin, Germany" />
        <DateField label={t('travel.depart')} value={depart} onChange={setDepart} optional={false} />
        <DateField label={t('travel.return')} value={ret} onChange={setRet} />
        <Text style={[type.small, { marginBottom: 6 }]}>{t('travel.passportDoc')}</Text>
        <View style={{ marginBottom: space.md }}>
          <Chips options={[{ value: '', label: t('common.none') }, ...data.documents.filter((d) => d.category === 'passport').map((d) => ({ value: d.id, label: d.title }))]} value={passportId} onChange={setPassportId} />
        </View>
        <Text style={[type.small, { marginBottom: 6 }]}>{t('travel.insuranceDoc')}</Text>
        <View style={{ marginBottom: space.md }}>
          <Chips options={[{ value: '', label: t('common.none') }, ...data.documents.filter((d) => d.category === 'insurance' || d.category === 'travel').map((d) => ({ value: d.id, label: d.title }))]} value={insuranceId} onChange={setInsuranceId} />
        </View>
        <Button title={t('common.save')} onPress={saveTrip} loading={busy} />
      </Screen>
    );

  const tr = trip!;
  const checks = tripChecks(tr, data.documents, t);
  const toggle = (itemId: string) => save('trips', { id: tr.id, checklist: tr.checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c)) });
  const addItem = async () => {
    if (!newItem.trim()) return;
    await save('trips', { id: tr.id, checklist: [...tr.checklist, { id: uuid(), label: newItem.trim(), done: false }] });
    setNewItem('');
  };
  const removeItem = (itemId: string) => save('trips', { id: tr.id, checklist: tr.checklist.filter((c) => c.id !== itemId) });
  const markVerified = async () => {
    const url = sourceUrl.trim();
    if (!/^https:\/\/[^\s]+\.[^\s]+/.test(url)) return Alert.alert(t('travel.invalidUrl'));
    await save('trips', { id: tr.id, requirements_source_url: url, requirements_verified_on: todayISO() });
  };
  const done = tr.checklist.filter((c) => c.done).length;

  return (
    <Screen>
      <Header title={tr.destination} right={<Pressable accessibilityRole="button" accessibilityLabel={t('common.edit')} hitSlop={10} onPress={() => setEditing(true)}><Ionicons name="create-outline" size={22} color={colors.white} /></Pressable>} />
      <Text style={[type.small, { marginBottom: space.md }]}>{formatDate(tr.depart_date)}{tr.return_date ? ` – ${formatDate(tr.return_date)}` : ''}</Text>
      <Card>
        {checks.map((c) => (
          <View key={c.key} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
            <Ionicons name={c.ok ? 'checkmark-circle' : c.warn ? 'alert-circle' : 'ellipse-outline'} size={24} color={c.ok ? colors.success : c.warn ? colors.warning : colors.muted} />
            <View style={{ marginStart: 12, flex: 1 }}>
              <Text style={[type.body, { fontWeight: '600' }]}>{c.label}</Text>
              <Text style={type.small}>{c.detail}</Text>
            </View>
          </View>
        ))}
      </Card>

      <SectionHeader title={`${t('travel.checklist')} (${done}/${tr.checklist.length})`} />
      {tr.checklist.map((c) => (
        <Pressable key={c.id} accessibilityRole="checkbox" accessibilityState={{ checked: c.done }} onPress={() => toggle(c.id)} onLongPress={() => Alert.alert(t('travel.removeItem'), c.label, [{ text: t('common.cancel'), style: 'cancel' }, { text: t('common.delete'), style: 'destructive', onPress: () => removeItem(c.id) }])} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Ionicons name={c.done ? 'checkbox' : 'square-outline'} size={22} color={c.done ? colors.cyan : colors.muted} />
          <Text style={[type.body, { marginStart: 12, flex: 1 }, c.done && { color: colors.muted, textDecorationLine: 'line-through' }]}>{c.label}</Text>
        </Pressable>
      ))}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md, gap: 8 }}>
        <TextInput value={newItem} onChangeText={setNewItem} placeholder={t('travel.addItem')} placeholderTextColor={colors.faint} onSubmitEditing={addItem} style={{ flex: 1, height: 46, borderRadius: radius.md, backgroundColor: colors.navy, borderWidth: 1, borderColor: colors.border, color: colors.white, paddingHorizontal: 14, textAlign: isRTL ? 'right' : 'left' }} accessibilityLabel={t('travel.addItem')} />
        <Pressable accessibilityRole="button" accessibilityLabel={t('common.add')} onPress={addItem} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.electric, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="add" size={24} color={colors.white} />
        </Pressable>
      </View>

      <SectionHeader title={t('travel.entryRequirements')} />
      <Banner tone="warning" text={t('travel.rulesDisclaimer')} />
      {OFFICIAL_SOURCES.map((s) => (
        <Pressable key={s.url} accessibilityRole="link" onPress={() => Linking.openURL(s.url)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10 }}>
          <Ionicons name="open-outline" size={16} color={colors.cyan} />
          <Text style={{ color: colors.cyan, marginStart: 8, fontSize: 14 }}>{s.label}</Text>
        </Pressable>
      ))}
      <View style={{ marginTop: space.md }}>
        <Field label={t('travel.sourceUrl')} value={sourceUrl} onChangeText={setSourceUrl} autoCapitalize="none" keyboardType="url" placeholder="https://" />
        {tr.requirements_verified_on && isValidISODate(tr.requirements_verified_on) && (
          <Text style={[type.small, { marginBottom: space.sm }]}>{t('travel.lastVerified', { date: formatDate(tr.requirements_verified_on) })}</Text>
        )}
        <Button variant="secondary" icon="checkmark-done-outline" title={t('travel.markVerified')} onPress={markVerified} />
      </View>

      <Button
        variant="danger"
        icon="trash-outline"
        title={t('travel.deleteTrip')}
        style={{ marginTop: space.xl }}
        onPress={() => Alert.alert(t('travel.deleteTrip'), '', [{ text: t('common.cancel'), style: 'cancel' }, { text: t('common.delete'), style: 'destructive', onPress: async () => { await removeLinked(tr.id); await remove('trips', tr.id, tr.destination); router.back(); } }])}
      />
    </Screen>
  );
}
