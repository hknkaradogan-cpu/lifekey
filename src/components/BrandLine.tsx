import React from 'react';
import { Text, TextStyle } from 'react-native';
import { useI18n } from '../i18n';
import { DEVELOPER_BRAND } from '../lib/brand';
import { colors, type } from '../theme';

/** Small "Developed by By-Hkn" line shown under the LIFEKEY logo. */
export function BrandLine({ style }: { style?: TextStyle }) {
  const { t } = useI18n();
  return (
    <Text accessibilityLabel={t('brand.developedBy', { brand: DEVELOPER_BRAND })} style={[type.tiny, { color: colors.muted, letterSpacing: 1, textAlign: 'center' }, style]}>
      {t('brand.developedBy', { brand: DEVELOPER_BRAND })}
    </Text>
  );
}
