// LIFEKEY design system — tokens derived from the official visual reference.
export const colors = {
  midnight: '#080E1B',
  navy: '#111D32',
  card: '#132240',
  cardHigh: '#182B4F',
  border: '#1F3358',
  electric: '#269FFF',
  cyan: '#42D6FF',
  white: '#FFFFFF',
  muted: '#91A1B8',
  faint: '#5D6E88',
  success: '#2ED47A',
  warning: '#FFB020',
  danger: '#FF5470',
  overlay: 'rgba(4,8,16,0.72)',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 };
export const radius = { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 };

export const type = {
  hero: { fontSize: 28, fontWeight: '700' as const, color: colors.white, letterSpacing: 0.2 },
  title: { fontSize: 20, fontWeight: '700' as const, color: colors.white },
  section: { fontSize: 17, fontWeight: '600' as const, color: colors.white },
  body: { fontSize: 15, color: colors.white },
  small: { fontSize: 13, color: colors.muted },
  tiny: { fontSize: 11, color: colors.muted },
};

/** Accent per functional area — matches the reference screen icons. */
export const accents = {
  vault: colors.electric,
  money: '#3DA9FF',
  radar: colors.cyan,
  reminder: '#FFB020',
  expense: '#2ED47A',
  travel: colors.electric,
};
