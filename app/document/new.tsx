import React, { useEffect, useState } from 'react';
import { Alert, Image, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Screen, Header, Button, Card, Banner, IconBadge } from '../../src/components/ui';
import { RewardOffer } from '../../src/components/RewardOffer';
import { DocumentForm, DocDraft, emptyDraft, draftToRecord } from '../../src/components/DocumentForm';
import { useStore } from '../../src/store';
import { friendlyError } from '../../src/lib/errors';
import { useI18n } from '../../src/i18n';
import { useReminders } from '../../src/lib/useReminders';
import { PickedFile, scanWithCamera, pickImage, pickPdf, storeLocally, uploadToCloud, extractWithAI } from '../../src/lib/documents';
import { uuid } from '../../src/lib/id';
import { colors, space, type } from '../../src/theme';

export default function NewDocument() {
  const { source } = useLocalSearchParams<{ source?: string }>();
  const { t, lang } = useI18n();
  const { save, prefs, mode, userId, canAdd, limits } = useStore();
  const { syncDocumentReminders } = useReminders();
  const [file, setFile] = useState<PickedFile | null>(null);
  const [draft, setDraft] = useState<DocDraft>(emptyDraft(prefs.currency));
  const [extracting, setExtracting] = useState(false);
  const [extracted, setExtracted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const atLimit = !canAdd('documents');

  const choose = async (kind: 'camera' | 'image' | 'file') => {
    try {
      const res = kind === 'camera' ? await scanWithCamera() : kind === 'image' ? await pickImage() : await pickPdf();
      if (res === 'denied') return Alert.alert(t('doc.cameraDenied'));
      if (res) {
        setFile(res);
        if (!draft.title) setDraft((d) => ({ ...d, title: res.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 60) }));
      }
    } catch (e: any) {
      Alert.alert(t('errors.generic'), friendlyError(t, e));
    }
  };

  useEffect(() => {
    if (atLimit) return;
    if (source === 'camera') choose('camera');
    if (source === 'file') choose('file');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const extract = async () => {
    if (!file) return;
    if (!prefs.ai_consent) {
      Alert.alert(t('doc.consentTitle'), t('doc.consentBody'), [{ text: t('common.cancel'), style: 'cancel' }, { text: t('settings.title'), onPress: () => router.push('/settings') }]);
      return;
    }
    setExtracting(true);
    try {
      const r = await extractWithAI(file.uri, file.mime, lang);
      // Only fill fields the AI actually found; never overwrite with guesses.
      setDraft((d) => ({
        ...d,
        title: r.title ?? d.title,
        category: r.category ?? d.category,
        issue_date: r.issue_date ?? d.issue_date,
        expiry_date: r.expiry_date ?? d.expiry_date,
        purchase_date: r.purchase_date ?? d.purchase_date,
        warranty_until: r.warranty_until ?? d.warranty_until,
        merchant: r.merchant ?? d.merchant,
        currency: r.currency ?? d.currency,
        amountText: r.amount != null ? String(r.amount) : d.amountText,
        ocr_text: r.text ?? d.ocr_text,
      }));
      setExtracted(true);
    } catch (e: any) {
      Alert.alert(t('doc.extractFailed'), e?.message === 'pdf_not_supported' ? t('doc.pdfNoExtract') : friendlyError(t, e));
    } finally {
      setExtracting(false);
    }
  };

  const onSave = async () => {
    if (!draft.title.trim()) return setTitleError(t('errors.required'));
    setSaving(true);
    try {
      const id = uuid();
      let file_uri: string | null = null;
      let storage_path: string | null = null;
      if (file) {
        file_uri = await storeLocally(file);
        if (mode === 'cloud' && userId) storage_path = await uploadToCloud(userId, id, file_uri, file.mime);
      }
      const doc = await save('documents', { id, ...draftToRecord(draft), file_uri, storage_path, mime_type: file?.mime ?? null } as any, draft.title.trim());
      await syncDocumentReminders(doc);
      router.replace(`/document/${doc.id}`);
    } catch (e: any) {
      Alert.alert(t('errors.saveFailed'), friendlyError(t, e));
    } finally {
      setSaving(false);
    }
  };

  if (atLimit)
    return (
      <Screen>
        <Header title={t('doc.newTitle')} />
        <Banner tone="warning" text={t('premium.limitReached', { n: limits.documents })} />
        <Button title={t('premium.upgrade')} onPress={() => router.replace('/premium')} />
        <RewardOffer types={['docs']} />
      </Screen>
    );

  return (
    <Screen>
      <Header title={t('doc.newTitle')} />
      {!file ? (
        <>
          <Text style={[type.small, { marginBottom: space.md }]}>{t('doc.chooseSource')}</Text>
          {(
            [
              ['camera', 'camera-outline', 'doc.fromCamera'],
              ['image', 'image-outline', 'doc.fromGallery'],
              ['file', 'document-attach-outline', 'doc.fromFile'],
            ] as const
          ).map(([k, icon, label]) => (
            <Card key={k} onPress={() => choose(k)} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }} accessibilityLabel={t(label)}>
              <IconBadge name={icon} color={colors.cyan} />
              <Text style={[type.body, { marginStart: space.md, fontWeight: '600' }]}>{t(label)}</Text>
            </Card>
          ))}
          <Text style={[type.small, { marginVertical: space.md, textAlign: 'center' }]}>{t('common.or')}</Text>
          <Button variant="secondary" title={t('doc.manualEntry')} onPress={() => setFile({ uri: '', mime: '', name: '' })} />
        </>
      ) : (
        <>
          {!!file.uri && (
            <Card style={{ alignItems: 'center', marginBottom: space.md, padding: space.md }}>
              {file.mime.startsWith('image/') ? (
                <Image source={{ uri: file.uri }} style={{ width: '100%', height: 220, borderRadius: 12 }} resizeMode="contain" accessibilityLabel={draft.title} />
              ) : (
                <View style={{ alignItems: 'center', padding: 20 }}>
                  <Ionicons name="document-text" size={56} color={colors.cyan} />
                  <Text style={[type.small, { marginTop: 8 }]}>{file.name}</Text>
                </View>
              )}
            </Card>
          )}
          {!!file.uri && mode === 'cloud' && file.mime.startsWith('image/') && !extracted && (
            <Button variant="secondary" icon="sparkles-outline" title={t('doc.extract')} onPress={extract} loading={extracting} style={{ marginBottom: space.md }} />
          )}
          {!!file.uri && mode !== 'cloud' && <Banner text={t('doc.extractNeedsCloud')} />}
          {extracted && <Banner tone="warning" text={t('doc.reviewExtracted')} />}
          <DocumentForm draft={draft} onChange={(d) => { setDraft(d); setTitleError(null); }} titleError={titleError} />
          <Button title={extracted ? t('doc.confirmSave') : t('common.save')} onPress={onSave} loading={saving} disabled={extracting} style={{ marginTop: space.md }} />
        </>
      )}
    </Screen>
  );
}
