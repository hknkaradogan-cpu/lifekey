import React, { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, Share, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Header, Card, Button, Field, ToggleRow, Banner, Loading, SectionHeader } from '../src/components/ui';
import { useStore } from '../src/store';
import { useI18n } from '../src/i18n';
import { EmergencyData, emergencyText, loadEmergency, saveEmergency } from '../src/lib/emergency';
import { colors, radius, space, type } from '../src/theme';

const telUrl = (n: string) => `tel:${n.replace(/[^\d+*#]/g, '')}`;

/** Emergency & vital information. No ads, available offline. */
export default function Emergency() {
  const { mode, userId } = useStore();
  const { t } = useI18n();
  const cloud = mode === 'cloud';
  const [d, setD] = useState<EmergencyData | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadEmergency(userId, cloud).then((x) => {
      setD(x);
      if (!x.updated_at) setEditing(true);
    });
  }, [userId, cloud]);

  if (!d)
    return (
      <Screen>
        <Header title={t('emergency.title')} />
        <Loading />
      </Screen>
    );

  const set = <K extends keyof EmergencyData>(k: K, v: EmergencyData[K]) => setD({ ...d, [k]: v });
  const setContact = (i: number, k: 'name' | 'phone' | 'relation', v: string) => set('contacts', d.contacts.map((c, j) => (j === i ? { ...c, [k]: v } : c)));

  const save = async () => {
    const contacts = d.contacts.filter((c) => c.name.trim() || c.phone.trim());
    if (contacts.some((c) => !/^[+\d][\d\s()-]{2,}$/.test(c.phone.trim()))) return Alert.alert(t('emergency.badPhone'));
    setBusy(true);
    try {
      const r = await saveEmergency({ ...d, contacts }, userId, cloud);
      setD({ ...d, contacts, updated_at: new Date().toISOString() });
      setEditing(false);
      if (cloud && !r.synced) Alert.alert(t('emergency.savedOffline'));
    } finally {
      setBusy(false);
    }
  };

  const share = () =>
    Share.share({
      message: emergencyText(d, {
        title: t('emergency.cardTitle'),
        name: t('auth.name'),
        blood: t('emergency.bloodType'),
        allergies: t('emergency.allergies'),
        medications: t('emergency.medications'),
        conditions: t('emergency.conditions'),
        contact: t('emergency.contact'),
        notes: t('emergency.notes'),
      }),
    });

  const call = (n: string) => Linking.openURL(telUrl(n)).catch(() => Alert.alert(t('emergency.cannotCall')));

  if (editing)
    return (
      <Screen>
        <Header title={t('emergency.edit')} />
        <Banner text={t('emergency.privacy')} icon="lock-closed-outline" />
        <Field label={t('auth.name')} value={d.full_name} onChangeText={(v) => set('full_name', v)} />
        <Field label={t('emergency.localNumber')} value={d.emergency_number} onChangeText={(v) => set('emergency_number', v)} keyboardType="phone-pad" placeholder="112 / 911 / 999" />
        <SectionHeader title={t('emergency.contacts')} />
        {d.contacts.map((c, i) => (
          <Card key={i} style={{ marginBottom: space.md }}>
            <Field label={t('emergency.contactName')} value={c.name} onChangeText={(v) => setContact(i, 'name', v)} />
            <Field label={t('emergency.phone')} value={c.phone} onChangeText={(v) => setContact(i, 'phone', v)} keyboardType="phone-pad" />
            <Field label={t('emergency.relation')} value={c.relation} onChangeText={(v) => setContact(i, 'relation', v)} />
            <Button variant="ghost" title={t('common.delete')} onPress={() => set('contacts', d.contacts.filter((_, j) => j !== i))} />
          </Card>
        ))}
        {d.contacts.length < 5 && <Button variant="secondary" icon="person-add-outline" title={t('emergency.addContact')} onPress={() => set('contacts', [...d.contacts, { name: '', phone: '', relation: '' }])} style={{ marginBottom: space.md }} />}
        <SectionHeader title={t('emergency.medical')} />
        <Field label={t('emergency.bloodType')} value={d.blood_type} onChangeText={(v) => set('blood_type', v)} placeholder="A+, 0-…" />
        <Field label={t('emergency.allergies')} value={d.allergies} onChangeText={(v) => set('allergies', v)} multiline />
        <Field label={t('emergency.medications')} value={d.medications} onChangeText={(v) => set('medications', v)} multiline />
        <Field label={t('emergency.conditions')} value={d.conditions} onChangeText={(v) => set('conditions', v)} multiline />
        <Field label={t('emergency.notes')} value={d.notes} onChangeText={(v) => set('notes', v)} multiline />
        {cloud && <ToggleRow label={t('emergency.shareFamily')} hint={t('emergency.shareFamilyHint')} value={d.share_with_family} onChange={(v) => set('share_with_family', v)} />}
        <Button title={t('common.save')} onPress={save} loading={busy} style={{ marginTop: space.md }} />
        {!!d.updated_at && <Button variant="ghost" title={t('common.cancel')} onPress={() => loadEmergency(userId, cloud).then((x) => { setD(x); setEditing(false); })} />}
      </Screen>
    );

  const info: [string, string][] = [
    ['emergency.bloodType', d.blood_type],
    ['emergency.allergies', d.allergies],
    ['emergency.medications', d.medications],
    ['emergency.conditions', d.conditions],
    ['emergency.notes', d.notes],
  ];

  return (
    <Screen>
      <Header title={t('emergency.title')} right={<Pressable accessibilityRole="button" accessibilityLabel={t('common.edit')} hitSlop={10} onPress={() => setEditing(true)}><Ionicons name="create-outline" size={22} color={colors.white} /></Pressable>} />
      {!!d.emergency_number && (
        <Pressable accessibilityRole="button" accessibilityLabel={t('emergency.callNumber', { n: d.emergency_number })} onPress={() => call(d.emergency_number)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, height: 64, borderRadius: radius.lg, backgroundColor: pressed ? '#C93A52' : colors.danger, marginBottom: space.md })}>
          <Ionicons name="call" size={24} color={colors.white} />
          <Text style={{ color: colors.white, fontSize: 18, fontWeight: '800' }}>{t('emergency.callNumber', { n: d.emergency_number })}</Text>
        </Pressable>
      )}
      {d.contacts.map((c, i) => (
        <Card key={i} onPress={() => call(c.phone)} accessibilityLabel={`${c.name} ${c.phone}`} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: space.sm, padding: space.md }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(46,212,122,0.15)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="call-outline" size={22} color={colors.success} />
          </View>
          <View style={{ flex: 1, marginStart: space.md }}>
            <Text style={[type.body, { fontWeight: '700' }]}>{c.name}</Text>
            <Text style={type.small}>{c.relation ? `${c.relation} · ` : ''}{c.phone}</Text>
          </View>
        </Card>
      ))}
      {d.contacts.length === 0 && <Banner tone="warning" text={t('emergency.noContacts')} />}
      <Card style={{ marginTop: space.sm }}>
        {!!d.full_name && <Text style={[type.title, { marginBottom: 6 }]}>{d.full_name}</Text>}
        {info.filter(([, v]) => v.trim()).map(([k, v], i) => (
          <View key={k} style={{ paddingVertical: 8, borderTopWidth: i || d.full_name ? 1 : 0, borderTopColor: colors.border }}>
            <Text style={type.tiny}>{t(k)}</Text>
            <Text style={[type.body, { marginTop: 2 }]}>{v}</Text>
          </View>
        ))}
        {info.every(([, v]) => !v.trim()) && <Text style={type.small}>{t('emergency.noMedical')}</Text>}
      </Card>
      <Banner text={t('emergency.lockScreen')} icon="phone-portrait-outline" />
      <Button variant="secondary" icon="share-outline" title={t('emergency.share')} onPress={share} />
      <Text style={[type.tiny, { textAlign: 'center', marginTop: space.md }]}>{cloud ? (d.share_with_family ? t('emergency.statusShared') : t('emergency.statusPrivate')) : t('emergency.statusDevice')}</Text>
    </Screen>
  );
}

