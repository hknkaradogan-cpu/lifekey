import React, { useEffect, useState } from 'react';
import { Alert, Image, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import { Screen, Header, Button, Card, EmptyState, Banner } from '../../src/components/ui';
import { DocumentForm, DocDraft, draftToRecord, recordToDraft } from '../../src/components/DocumentForm';
import { useStore } from '../../src/store';
import { friendlyError } from '../../src/lib/errors';
import { useI18n } from '../../src/i18n';
import { useReminders } from '../../src/lib/useReminders';
import { signedUrl } from '../../src/lib/documents';
import { daysUntil } from '../../src/lib/id';
import { relDays } from '../../src/lib/format';
import { CATEGORY_ICON } from '../../src/lib/categories';
import { colors, space, type } from '../../src/theme';

export default function DocumentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, save, remove, prefs } = useStore();
  const { t, formatDate, formatMoney } = useI18n();
  const { syncDocumentReminders, removeLinked } = useReminders();
  const doc = data.documents.find((d) => d.id === id);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<DocDraft | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!doc) return;
      if (doc.file_uri) setPreview(doc.file_uri);
      else if (doc.storage_path) {
        const url = await signedUrl(doc.storage_path);
        if (alive) setPreview(url);
      }
    })();
    return () => {
      alive = false;
    };
  }, [doc?.file_uri, doc?.storage_path]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!doc)
    return (
      <Screen>
        <Header title={t('vault.title')} />
        <EmptyState icon="document-outline" title={t('doc.notFound')} />
      </Screen>
    );

  const linked = data.reminders.filter((r) => r.source_id === doc.id && !r.done);
  const isImage = doc.mime_type?.startsWith('image/');

  const onDelete = () =>
    Alert.alert(t('doc.deleteTitle'), t('doc.deleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await removeLinked(doc.id);
            await remove('documents', doc.id, doc.title);
            router.back();
          } catch (e: any) {
            Alert.alert(t('errors.generic'), friendlyError(t, e));
          }
        },
      },
    ]);

  const onSave = async () => {
    if (!draft || !draft.title.trim()) return;
    setSaving(true);
    try {
      const updated = await save('documents', { id: doc.id, ...draftToRecord(draft) }, draft.title.trim());
      await syncDocumentReminders(updated);
      setEditing(false);
    } catch (e: any) {
      Alert.alert(t('errors.saveFailed'), friendlyError(t, e));
    } finally {
      setSaving(false);
    }
  };

  const openFile = async () => {
    if (doc.file_uri && (await Sharing.isAvailableAsync())) await Sharing.shareAsync(doc.file_uri, { mimeType: doc.mime_type ?? undefined, dialogTitle: doc.title });
    else Alert.alert(t('doc.fileUnavailable'));
  };

  const fields: [string, string | null][] = [
    ['doc.type', t(`docCat.${doc.category}`)],
    ['doc.issueDate', doc.issue_date ? formatDate(doc.issue_date) : null],
    ['doc.expiryDate', doc.expiry_date ? `${formatDate(doc.expiry_date)} · ${relDays(t, daysUntil(doc.expiry_date)!)}` : null],
    ['doc.purchaseDate', doc.purchase_date ? formatDate(doc.purchase_date) : null],
    ['doc.warrantyUntil', doc.warranty_until ? `${formatDate(doc.warranty_until)} · ${relDays(t, daysUntil(doc.warranty_until)!)}` : null],
    ['doc.merchant', doc.merchant],
    ['doc.amount', doc.amount != null && doc.currency ? formatMoney(doc.amount, doc.currency) : null],
    ['doc.notes', doc.notes],
  ];

  return (
    <Screen>
      <Header
        title={editing ? t('common.edit') : doc.title}
        right={
          !editing && (
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.edit')} hitSlop={10} onPress={() => { setDraft(recordToDraft(doc, prefs.currency)); setEditing(true); }}>
              <Ionicons name="create-outline" size={22} color={colors.white} />
            </Pressable>
          )
        }
      />
      {editing && draft ? (
        <>
          <DocumentForm draft={draft} onChange={setDraft} />
          <Button title={t('common.save')} onPress={onSave} loading={saving} />
          <Button variant="ghost" title={t('common.cancel')} onPress={() => setEditing(false)} style={{ marginTop: 6 }} />
        </>
      ) : (
        <>
          <Card style={{ alignItems: 'center', padding: space.md, marginBottom: space.md }} onPress={doc.file_uri ? openFile : undefined} accessibilityLabel={t('doc.open')}>
            {preview && isImage ? (
              <Image source={{ uri: preview }} style={{ width: '100%', height: 240, borderRadius: 12 }} resizeMode="contain" accessibilityLabel={doc.title} />
            ) : (
              <View style={{ alignItems: 'center', padding: 24 }}>
                <Ionicons name={doc.file_uri || doc.storage_path ? 'document-text' : CATEGORY_ICON[doc.category]} size={56} color={colors.cyan} />
                <Text style={[type.small, { marginTop: 8 }]}>{doc.file_uri || doc.storage_path ? t('doc.tapToOpen') : t('doc.noFile')}</Text>
              </View>
            )}
          </Card>
          {doc.shared_with_family && <Banner text={t('doc.sharedNote')} icon="people-outline" />}
          <Card>
            {fields
              .filter(([, v]) => v)
              .map(([k, v], i) => (
                <View key={k} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                  <Text style={type.tiny}>{t(k)}</Text>
                  <Text style={[type.body, { marginTop: 3 }]}>{v}</Text>
                </View>
              ))}
          </Card>
          {!!doc.ocr_text && (
            <Card style={{ marginTop: space.md }}>
              <Text style={type.tiny}>{t('doc.extractedText')}</Text>
              <Text style={[type.small, { color: colors.white, marginTop: 6, lineHeight: 19 }]} selectable>{doc.ocr_text}</Text>
            </Card>
          )}
          <Text style={[type.section, { marginTop: space.xl, marginBottom: space.sm }]}>{t('doc.reminders')}</Text>
          {linked.length === 0 ? (
            <Text style={type.small}>{t('doc.noReminders')}</Text>
          ) : (
            linked.map((r) => (
              <Card key={r.id} onPress={() => router.push(`/reminder/edit?id=${r.id}`)} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8, padding: space.md }}>
                <Ionicons name="notifications-outline" size={18} color={colors.warning} />
                <Text style={[type.body, { flex: 1, marginStart: 10 }]}>{r.title}</Text>
                <Text style={type.tiny}>{formatDate(r.due_at)}</Text>
              </Card>
            ))
          )}
          <Button variant="secondary" icon="add" title={t('doc.addReminder')} onPress={() => router.push(`/reminder/edit?sourceId=${doc.id}&title=${encodeURIComponent(doc.title)}`)} style={{ marginTop: space.sm }} />
          <Button variant="danger" icon="trash-outline" title={t('doc.delete')} onPress={onDelete} style={{ marginTop: space.xl }} />
          <Text style={[type.tiny, { textAlign: 'center', marginTop: 10 }]}>{t('doc.added', { date: formatDate(doc.created_at) })}</Text>
        </>
      )}
    </Screen>
  );
}
