import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Screen, Header, Card } from './ui';
import { useI18n } from '../i18n';
import { APP_NAME, DEVELOPER_BRAND } from '../lib/brand';
import { colors, space, type } from '../theme';

const UPDATED = '2026-12-02';

/** Renders one legal document (privacy or terms) from the i18n dictionary. */
export function LegalDocument({ kind }: { kind: 'privacy' | 'terms' }) {
  const { t } = useI18n();
  const vars = { operator: DEVELOPER_BRAND, date: UPDATED };
  const sections = Array.from({ length: 10 }, (_, i) => `s${i + 1}`);
  return (
    <Screen scroll={false}>
      <Header title={t(`legal.${kind}.title`)} />
      <ScrollView contentContainerStyle={{ paddingBottom: space.xl }}>
        <Card style={{ marginBottom: space.md }}>
          <Text style={[type.body, { fontWeight: '600' }]}>{APP_NAME}</Text>
          <Text style={[type.small, { marginTop: 4 }]}>{t('brand.developedBy', { brand: DEVELOPER_BRAND })}</Text>
          <Text style={[type.tiny, { marginTop: 6 }]}>{t('legal.updated', vars)}</Text>
          <Text style={[type.tiny, { marginTop: 6, color: colors.faint }]}>{t('legal.templateNote')}</Text>
        </Card>
        {sections.map((s) => (
          <View key={s} style={{ marginBottom: space.md }}>
            <Text style={[type.section, { marginBottom: 6 }]}>{t(`legal.${kind}.${s}.title`)}</Text>
            <Text style={[type.small, { color: colors.white, lineHeight: 20 }]}>{t(`legal.${kind}.${s}.body`, vars)}</Text>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}
