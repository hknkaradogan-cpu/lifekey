import { daysUntil } from './id';
import type { IconName } from '../components/ui';
import type { DocumentRecord, PaymentRecord, ReminderRecord, TripRecord } from '../store/types';
import { colors, accents } from '../theme';

export interface UpcomingItem {
  key: string;
  kind: 'doc_expiry' | 'warranty' | 'payment' | 'reminder' | 'trip';
  title: string;
  date: string;
  days: number;
  icon: IconName;
  color: string;
  route: string;
  reminder?: ReminderRecord;
}

/**
 * Merges everything time-sensitive into one list. Records that already have a
 * linked reminder are represented by that reminder only (no duplicates).
 */
export function buildUpcoming(input: { documents: DocumentRecord[]; payments: PaymentRecord[]; reminders: ReminderRecord[]; trips: TripRecord[] }, horizonDays = 365): UpcomingItem[] {
  const items: UpcomingItem[] = [];
  const linked = new Set(input.reminders.filter((r) => r.source_id && !r.done).map((r) => `${r.source_type}:${r.source_id}:${r.kind}`));
  const linkedAny = (type: string, id: string, kind: string) => linked.has(`${type}:${id}:${kind}`);
  const within = (n: number | null): n is number => n != null && n >= -30 && n <= horizonDays;

  for (const r of input.reminders) {
    if (r.done) continue;
    const n = daysUntil(r.due_at);
    if (!within(n)) continue;
    const meta = kindMeta(r.kind);
    items.push({ key: `r-${r.id}`, kind: 'reminder', title: r.title, date: r.due_at, days: n, icon: meta.icon, color: meta.color, route: r.source_type === 'document' && r.source_id ? `/document/${r.source_id}` : `/reminder/edit?id=${r.id}`, reminder: r });
  }
  for (const d of input.documents) {
    const n = daysUntil(d.expiry_date);
    if (within(n) && !linkedAny('document', d.id, 'document')) items.push({ key: `d-${d.id}`, kind: 'doc_expiry', title: d.title, date: d.expiry_date!, days: n, icon: d.category === 'passport' ? 'globe-outline' : 'document-text-outline', color: accents.vault, route: `/document/${d.id}` });
    const w = daysUntil(d.warranty_until);
    if (within(w) && !linkedAny('document', d.id, 'warranty')) items.push({ key: `w-${d.id}`, kind: 'warranty', title: d.title, date: d.warranty_until!, days: w, icon: 'shield-checkmark-outline', color: colors.cyan, route: `/document/${d.id}` });
  }
  for (const p of input.payments) {
    if (!p.active) continue;
    const n = daysUntil(p.next_due);
    if (within(n) && !linkedAny('payment', p.id, p.is_subscription ? 'subscription' : 'payment')) items.push({ key: `p-${p.id}`, kind: 'payment', title: p.name, date: p.next_due, days: n, icon: p.is_subscription ? 'repeat-outline' : 'card-outline', color: accents.money, route: `/payment/edit?id=${p.id}` });
  }
  for (const t of input.trips) {
    const n = daysUntil(t.depart_date);
    if (within(n) && n >= 0) items.push({ key: `t-${t.id}`, kind: 'trip', title: t.destination, date: t.depart_date, days: n, icon: 'airplane-outline', color: accents.travel, route: `/trip/${t.id}` });
  }
  return items.sort((a, b) => a.days - b.days);
}

export function kindMeta(kind: ReminderRecord['kind']): { icon: IconName; color: string } {
  switch (kind) {
    case 'document':
      return { icon: 'document-text-outline', color: accents.vault };
    case 'warranty':
      return { icon: 'shield-checkmark-outline', color: colors.cyan };
    case 'payment':
      return { icon: 'card-outline', color: accents.money };
    case 'subscription':
      return { icon: 'repeat-outline', color: accents.money };
    case 'insurance':
      return { icon: 'umbrella-outline', color: '#8E7CFF' };
    case 'appointment':
      return { icon: 'calendar-outline', color: accents.reminder };
    case 'task':
      return { icon: 'checkbox-outline', color: colors.success };
    default:
      return { icon: 'notifications-outline', color: accents.reminder };
  }
}
