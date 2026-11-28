import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { parseDate } from './id';
import type { ReminderRecord } from '../store/types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('reminders', {
      name: 'Reminders',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#269FFF',
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

/**
 * Schedules local notifications for a reminder. Any previously scheduled
 * notifications for the same reminder are cancelled first, so editing a
 * reminder never produces duplicates. Times are computed in the device's
 * local time zone (09:00 on each lead day).
 */
export async function scheduleReminder(r: ReminderRecord, texts: (daysBefore: number) => { title: string; body: string }): Promise<string[]> {
  await cancelReminder(r);
  if (r.done) return [];
  const granted = await ensureNotificationPermission();
  if (!granted) return [];
  const due = parseDate(r.due_at);
  const ids: string[] = [];
  const leads = Array.from(new Set([...r.remind_days_before, 0])).sort((a, b) => b - a);
  for (const lead of leads) {
    const when = new Date(due);
    when.setDate(when.getDate() - lead);
    if (r.due_at.length === 10 || lead > 0) when.setHours(9, 0, 0, 0);
    if (when.getTime() <= Date.now() + 5000) continue;
    const { title, body } = texts(lead);
    const id = await Notifications.scheduleNotificationAsync({
      content: { title, body, data: { reminderId: r.id } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when, channelId: 'reminders' },
    });
    ids.push(id);
  }
  return ids;
}

export async function cancelReminder(r: Pick<ReminderRecord, 'notification_ids'>) {
  for (const id of r.notification_ids ?? []) {
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      /* already fired or removed */
    }
  }
}

export async function cancelAll() {
  await Notifications.cancelAllScheduledNotificationsAsync();
}
