import React from 'react';
import { Text, View } from 'react-native';
import { Chips, DateField, Field, ToggleRow } from './ui';
import { useI18n } from '../i18n';
import { DOC_CATEGORIES, DocCategory, DocumentRecord } from '../store/types';
import { CURRENCIES } from '../lib/categories';
import { space, type } from '../theme';

export type DocDraft = Pick<DocumentRecord, 'title' | 'category' | 'issue_date' | 'expiry_date' | 'purchase_date' | 'warranty_until' | 'merchant' | 'notes' | 'currency' | 'shared_with_family' | 'ocr_text'> & { amountText: string };

export const emptyDraft = (currency: string): DocDraft => ({
  title: '',
  category: 'other',
  issue_date: null,
  expiry_date: null,
  purchase_date: null,
  warranty_until: null,
  merchant: null,
  notes: null,
  currency,
  amountText: '',
  shared_with_family: false,
  ocr_text: null,
});

export function DocumentForm({ draft, onChange, titleError }: { draft: DocDraft; onChange: (d: DocDraft) => void; titleError?: string | null }) {
  const { t } = useI18n();
  const set = <K extends keyof DocDraft>(k: K, v: DocDraft[K]) => onChange({ ...draft, [k]: v });
  const finance = ['invoice', 'receipt', 'warranty', 'contract', 'insurance'].includes(draft.category);
  return (
    <View>
      <Field label={t('doc.name')} value={draft.title} onChangeText={(v) => set('title', v)} error={titleError} />
      <Text style={[type.small, { marginBottom: 6 }]}>{t('doc.type')}</Text>
      <View style={{ marginBottom: space.md }}>
        <Chips<DocCategory> options={DOC_CATEGORIES.map((c) => ({ value: c, label: t(`docCat.${c}`) }))} value={draft.category} onChange={(v) => set('category', v)} />
      </View>
      <DateField label={t('doc.issueDate')} value={draft.issue_date} onChange={(v) => set('issue_date', v)} />
      <DateField label={t('doc.expiryDate')} value={draft.expiry_date} onChange={(v) => set('expiry_date', v)} />
      {finance && (
        <>
          <DateField label={t('doc.purchaseDate')} value={draft.purchase_date} onChange={(v) => set('purchase_date', v)} />
          <DateField label={t('doc.warrantyUntil')} value={draft.warranty_until} onChange={(v) => set('warranty_until', v)} />
          <Field label={t('doc.merchant')} value={draft.merchant ?? ''} onChangeText={(v) => set('merchant', v || null)} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Field label={t('doc.amount')} value={draft.amountText} onChangeText={(v) => set('amountText', v.replace(',', '.'))} keyboardType="decimal-pad" />
            </View>
          </View>
          <Text style={[type.small, { marginBottom: 6 }]}>{t('common.currency')}</Text>
          <View style={{ marginBottom: space.md }}>
            <Chips options={CURRENCIES.map((c) => ({ value: c, label: c }))} value={draft.currency ?? 'USD'} onChange={(v) => set('currency', v)} />
          </View>
        </>
      )}
      <Field label={t('doc.notes')} value={draft.notes ?? ''} onChangeText={(v) => set('notes', v || null)} multiline />
      {draft.ocr_text != null && <Field label={t('doc.extractedText')} value={draft.ocr_text} onChangeText={(v) => set('ocr_text', v)} multiline />}
      <ToggleRow label={t('doc.shareFamily')} hint={t('doc.shareFamilyHint')} value={draft.shared_with_family} onChange={(v) => set('shared_with_family', v)} />
    </View>
  );
}

export function draftToRecord(d: DocDraft): Partial<DocumentRecord> {
  const amount = d.amountText.trim() ? Number(d.amountText) : null;
  return {
    title: d.title.trim(),
    category: d.category,
    issue_date: d.issue_date,
    expiry_date: d.expiry_date,
    purchase_date: d.purchase_date,
    warranty_until: d.warranty_until,
    merchant: d.merchant?.trim() || null,
    notes: d.notes?.trim() || null,
    amount: amount != null && !isNaN(amount) ? amount : null,
    currency: amount != null ? d.currency : null,
    shared_with_family: d.shared_with_family,
    ocr_text: d.ocr_text,
  };
}

export function recordToDraft(r: DocumentRecord, fallbackCurrency: string): DocDraft {
  return {
    title: r.title,
    category: r.category,
    issue_date: r.issue_date,
    expiry_date: r.expiry_date,
    purchase_date: r.purchase_date,
    warranty_until: r.warranty_until,
    merchant: r.merchant,
    notes: r.notes,
    currency: r.currency ?? fallbackCurrency,
    amountText: r.amount != null ? String(r.amount) : '',
    shared_with_family: r.shared_with_family,
    ocr_text: r.ocr_text,
  };
}
