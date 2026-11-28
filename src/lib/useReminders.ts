import { useCallback } from 'react';
import { useStore } from '../store';
import { useI18n } from '../i18n';
import { scheduleReminder } from './notifications';
import type { DocumentRecord, ReminderKind, ReminderRecord } from '../store/types';

/** Saves reminders and keeps their local notifications in sync (no duplicates). */
export function useReminders() {
  const { save, remove, data, prefs } = useStore();
  const { t, formatDate } = useI18n();

  const saveReminder = useCallback(
    async (rec: Partial<ReminderRecord> & { title: string; due_at: string; kind: ReminderKind }) => {
      const base: Partial<ReminderRecord> = {
        remind_days_before: prefs.default_reminder_days,
        source_type: null,
        source_id: null,
        done: false,
        notification_ids: [],
        shared_with_family: false,
        ...rec,
      };
      const saved = await save('reminders', base, rec.title);
      if (!prefs.notifications_enabled) return saved;
      const ids = await scheduleReminder(saved, (lead) => ({
        title: saved.title,
        body: lead === 0 ? t('notify.today', { date: formatDate(saved.due_at) }) : t('notify.inDays', { days: lead, date: formatDate(saved.due_at) }),
      })).catch(() => [] as string[]);
      if (ids.join() !== (saved.notification_ids ?? []).join()) return save('reminders', { id: saved.id, notification_ids: ids });
      return saved;
    },
    [save, prefs, t, formatDate],
  );

  /** Creates or updates the single reminder linked to a record (e.g. passport expiry). */
  const syncLinkedReminder = useCallback(
    async (opts: { source_type: 'document' | 'payment' | 'trip'; source_id: string; kind: ReminderKind; title: string; date: string | null }) => {
      const existing = data.reminders.find((r) => r.source_type === opts.source_type && r.source_id === opts.source_id && r.kind === opts.kind);
      if (!opts.date) {
        if (existing) await remove('reminders', existing.id);
        return null;
      }
      return saveReminder({ ...(existing ? { id: existing.id, remind_days_before: existing.remind_days_before } : {}), title: opts.title, due_at: opts.date, kind: opts.kind, source_type: opts.source_type, source_id: opts.source_id, done: false });
    },
    [data.reminders, saveReminder, remove],
  );

  /** Keeps expiry / warranty reminders of a document in sync with its dates. */
  const syncDocumentReminders = useCallback(
    async (doc: DocumentRecord) => {
      await syncLinkedReminder({ source_type: 'document', source_id: doc.id, kind: 'document', title: t('reminder.docExpires', { title: doc.title }), date: doc.expiry_date });
      await syncLinkedReminder({ source_type: 'document', source_id: doc.id, kind: 'warranty', title: t('reminder.warrantyEnds', { title: doc.title }), date: doc.warranty_until });
    },
    [syncLinkedReminder, t],
  );

  /** Removes every reminder linked to a record (used when the record is deleted). */
  const removeLinked = useCallback(
    async (source_id: string) => {
      for (const r of data.reminders.filter((x) => x.source_id === source_id)) await remove('reminders', r.id);
    },
    [data.reminders, remove],
  );

  const toggleDone = useCallback(
    async (r: ReminderRecord) => saveReminder({ ...r, done: !r.done }),
    [saveReminder],
  );

  return { saveReminder, syncLinkedReminder, syncDocumentReminders, removeLinked, toggleDone };
}
