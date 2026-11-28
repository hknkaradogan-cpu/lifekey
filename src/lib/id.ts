import * as Crypto from 'expo-crypto';

export const uuid = () => Crypto.randomUUID();
export const nowISO = () => new Date().toISOString();

export const todayISO = () => toISODate(new Date());
export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export function parseDate(iso: string): Date {
  return new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
}
/** Whole days from today (local time) to the given date. Negative = past. */
export function daysUntil(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const target = parseDate(iso);
  if (isNaN(target.getTime())) return null;
  const a = new Date();
  a.setHours(0, 0, 0, 0);
  const b = new Date(target);
  b.setHours(0, 0, 0, 0);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}
export function addInterval(iso: string, interval: 'weekly' | 'monthly' | 'quarterly' | 'yearly'): string {
  const d = parseDate(iso);
  if (interval === 'weekly') d.setDate(d.getDate() + 7);
  if (interval === 'monthly') d.setMonth(d.getMonth() + 1);
  if (interval === 'quarterly') d.setMonth(d.getMonth() + 3);
  if (interval === 'yearly') d.setFullYear(d.getFullYear() + 1);
  return toISODate(d);
}
export const isValidISODate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parseDate(s).getTime());
