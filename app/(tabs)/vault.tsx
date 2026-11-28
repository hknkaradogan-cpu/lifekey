import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card, Chips, EmptyState, Header, IconBadge, Row, s as ui } from '../../src/components/ui';
import { CATEGORY_ICON } from '../../src/lib/categories';
import { useStore } from '../../src/store';
import { useI18n } from '../../src/i18n';
import { DOC_CATEGORIES, DocCategory, VAULT_GROUPS } from '../../src/store/types';
import { daysUntil } from '../../src/lib/id';
import { relDays } from '../../src/lib/format';
import { colors, space, type, radius } from '../../src/theme';

type Group = keyof typeof VAULT_GROUPS;

export default function Vault() {
  const { data } = useStore();
  const { t, formatDate, isRTL } = useI18n();
  const [q, setQ] = useState('');
  const [group, setGroup] = useState<Group>('all');
  const [cat, setCat] = useState<DocCategory | null>(null);

  const groupCats = VAULT_GROUPS[group] ?? [...DOC_CATEGORIES];
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    data.documents.forEach((d) => (c[d.category] = (c[d.category] ?? 0) + 1));
    return c;
  }, [data.documents]);

  const docs = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return data.documents.filter((d) => {
      if (cat && d.category !== cat) return false;
      if (!cat && !groupCats.includes(d.category)) return false;
      if (!needle) return true;
      return [d.title, d.merchant, d.notes, d.ocr_text, t(`docCat.${d.category}`)].some((x) => x?.toLowerCase().includes(needle));
    });
  }, [data.documents, q, cat, groupCats, t]);

  const tiles = (group === 'all' ? (['passport', 'driving_license', 'invoice', 'warranty', 'identity', 'insurance', 'contract', 'receipt', 'travel', 'other'] as DocCategory[]) : groupCats).filter((c) => group !== 'all' || (counts[c] ?? 0) > 0 || ['passport', 'driving_license', 'invoice', 'warranty'].includes(c));

  const header = (
    <View>
      <Header title={t('vault.title')} back={false} icon="shield-checkmark-outline" right={
        <Pressable accessibilityRole="button" accessibilityLabel={t('settings.title')} hitSlop={10} onPress={() => router.push('/settings')}>
          <Ionicons name="settings-outline" size={22} color={colors.white} />
        </Pressable>
      } />
      <View style={[ui.input, { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: radius.pill }]}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder={t('vault.search')} placeholderTextColor={colors.faint} style={{ flex: 1, color: colors.white, fontSize: 15, textAlign: isRTL ? 'right' : 'left' }} accessibilityLabel={t('vault.search')} />
        {!!q && <Ionicons name="close-circle" size={18} color={colors.muted} onPress={() => setQ('')} />}
      </View>
      <View style={{ marginTop: space.md }}>
        <Chips<Group>
          options={(Object.keys(VAULT_GROUPS) as Group[]).map((g) => ({ value: g, label: t(`vault.group.${g}`) }))}
          value={group}
          onChange={(g) => {
            setGroup(g);
            setCat(null);
          }}
        />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: space.md }}>
        {tiles.map((c) => {
          const active = cat === c;
          return (
            <Pressable key={c} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => setCat(active ? null : c)} style={({ pressed }) => ({ width: '48%', flexGrow: 1, alignItems: 'center', paddingVertical: 18, borderRadius: radius.lg, backgroundColor: active ? colors.cardHigh : pressed ? colors.cardHigh : colors.card, borderWidth: 1, borderColor: active ? colors.electric : colors.border })}>
              <IconBadge name={CATEGORY_ICON[c]} size={50} color={colors.cyan} bg="rgba(38,159,255,0.16)" />
              <Text style={[type.body, { fontWeight: '600', marginTop: 10 }]}>{t(`docCat.${c}`)}</Text>
              <Text style={type.tiny}>{t('vault.items', { n: counts[c] ?? 0 })}</Text>
            </Pressable>
          );
        })}
      </View>
      <Card onPress={() => router.push('/document/new')} style={{ flexDirection: 'row', alignItems: 'center', marginTop: space.md }} accessibilityLabel={t('vault.add')}>
        <IconBadge name="camera" color={colors.cyan} size={48} />
        <View style={{ flex: 1, marginHorizontal: space.md }}>
          <Text style={[type.body, { fontWeight: '700' }]}>{t('vault.add')}</Text>
          <Text style={type.small}>{t('vault.addSub')}</Text>
        </View>
        <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={colors.muted} />
      </Card>
      <Text style={[type.section, { marginTop: space.xl, marginBottom: space.md }]}>
        {cat ? t(`docCat.${cat}`) : t('vault.allDocs')} ({docs.length})
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={ui.screen} edges={['top']}>
      <FlatList
        data={docs}
        keyExtractor={(d) => d.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: 40 }}
        initialNumToRender={12}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<EmptyState icon="folder-open-outline" title={q ? t('vault.noResults') : t('vault.empty')} body={q ? undefined : t('vault.emptyBody')} />}
        renderItem={({ item: d }) => {
          const n = daysUntil(d.expiry_date ?? d.warranty_until);
          return (
            <Row
              icon={CATEGORY_ICON[d.category]}
              title={d.title}
              subtitle={t(`docCat.${d.category}`) + (d.merchant ? ` · ${d.merchant}` : '')}
              meta={n != null ? `${t(d.expiry_date ? 'vault.expires' : 'vault.warrantyUntil')} ${formatDate(d.expiry_date ?? d.warranty_until)} · ${relDays(t, n)}` : formatDate(d.created_at)}
              right={n != null && n <= 30 ? <Ionicons name="alert-circle" size={20} color={n < 0 ? colors.danger : colors.warning} /> : undefined}
              onPress={() => router.push(`/document/${d.id}`)}
            />
          );
        }}
      />
    </SafeAreaView>
  );
}
