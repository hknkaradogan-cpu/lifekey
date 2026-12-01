export type ISODate = string; // YYYY-MM-DD
export type ISODateTime = string;

export const DOC_CATEGORIES = [
  'passport',
  'identity',
  'driving_license',
  'health',
  'property',
  'invoice',
  'receipt',
  'warranty',
  'contract',
  'insurance',
  'travel',
  'personal',
  'other',
] as const;
export type DocCategory = (typeof DOC_CATEGORIES)[number];

/** Filter groups shown as chips on the Smart Vault screen (matches reference). */
export const VAULT_GROUPS: Record<'all' | 'ids' | 'finance' | 'travel' | 'other', DocCategory[] | null> = {
  all: null,
  ids: ['passport', 'identity', 'driving_license', 'health'],
  finance: ['invoice', 'receipt', 'warranty', 'contract', 'insurance', 'property'],
  travel: ['travel', 'passport'],
  other: ['personal', 'other'],
};

export interface BaseRecord {
  id: string;
  user_id?: string;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface DocumentRecord extends BaseRecord {
  title: string;
  category: DocCategory;
  file_uri: string | null; // local file uri or storage path (private bucket)
  storage_path?: string | null;
  mime_type: string | null;
  ocr_text: string | null;
  issue_date: ISODate | null;
  expiry_date: ISODate | null;
  purchase_date: ISODate | null;
  warranty_until: ISODate | null;
  amount: number | null;
  currency: string | null;
  merchant: string | null;
  notes: string | null;
  shared_with_family: boolean;
}

export type ReminderKind = 'document' | 'warranty' | 'payment' | 'subscription' | 'insurance' | 'appointment' | 'task' | 'custom';

export interface ReminderRecord extends BaseRecord {
  title: string;
  kind: ReminderKind;
  due_at: ISODateTime;
  remind_days_before: number[]; // e.g. [30, 7, 1]
  source_type: 'document' | 'payment' | 'trip' | null;
  source_id: string | null;
  done: boolean;
  notification_ids: string[];
  shared_with_family: boolean;
}

export type PaymentInterval = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface PaymentRecord extends BaseRecord {
  name: string;
  amount: number;
  currency: string;
  interval: PaymentInterval;
  next_due: ISODate;
  category: string;
  is_subscription: boolean;
  active: boolean;
}

export const EXPENSE_CATEGORIES = ['food', 'transport', 'housing', 'bills', 'shopping', 'health', 'entertainment', 'travel', 'education', 'other'] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface ExpenseRecord extends BaseRecord {
  title: string;
  amount: number;
  currency: string;
  category: ExpenseCategory;
  spent_on: ISODate;
  payment_id: string | null;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface TripRecord extends BaseRecord {
  destination: string;
  depart_date: ISODate;
  return_date: ISODate | null;
  passport_doc_id: string | null;
  insurance_doc_id: string | null;
  visa_doc_id: string | null;
  requirements_source_url: string | null;
  requirements_verified_on: ISODate | null;
  checklist: ChecklistItem[];
}

export interface NotificationRecord extends BaseRecord {
  title: string;
  body: string;
  read: boolean;
  link: string | null;
}

export interface ActivityRecord extends BaseRecord {
  action: 'created' | 'updated' | 'deleted' | 'completed' | 'exported';
  entity: string;
  label: string;
}

export interface FamilyTaskRecord extends BaseRecord {
  group_id: string;
  title: string;
  assigned_to: string | null;
  due_on: ISODate | null;
  done: boolean;
}

export interface Collections {
  documents: DocumentRecord;
  reminders: ReminderRecord;
  recurring_payments: PaymentRecord;
  expenses: ExpenseRecord;
  trips: TripRecord;
  notifications: NotificationRecord;
  user_activity: ActivityRecord;
}
export type CollectionName = keyof Collections;
export const COLLECTIONS: CollectionName[] = ['documents', 'reminders', 'recurring_payments', 'expenses', 'trips', 'notifications', 'user_activity'];

export interface Preferences {
  language: string;
  currency: string;
  notifications_enabled: boolean;
  default_reminder_days: number[];
  ai_consent: boolean;
  onboarded: boolean;
}

export const FREE_LIMITS = { documents: 25, reminders: 30, recurring_payments: 15, ai_per_day: 10 };
export const PREMIUM_LIMITS = { documents: 1000, reminders: 1000, recurring_payments: 500, ai_per_day: 200 };
