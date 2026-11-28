type T = (key: string, vars?: Record<string, string | number>) => string;

export function relDays(t: T, n: number): string {
  if (n === 0) return t('time.today');
  if (n === 1) return t('time.tomorrow');
  if (n < 0) return t('time.overdue', { n: -n });
  return t('time.inDays', { n });
}
