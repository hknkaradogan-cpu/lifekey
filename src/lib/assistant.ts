import { daysUntil, parseDate } from './id';
import type { DocumentRecord, ExpenseRecord, PaymentRecord, ReminderRecord, TripRecord } from '../store/types';

export interface AssistantSource {
  label: string;
  route: string; // in-app link to the record
}
export interface AssistantAnswer {
  facts: string[]; // statements read directly from the user's records
  suggestions: string[]; // advice, clearly separated from facts
  sources: AssistantSource[];
  draft?: string; // e.g. a cancellation message the user can copy
}

export type Intent = 'passport' | 'payments_month' | 'warranties' | 'subscriptions' | 'week' | 'expiring' | 'cancel' | 'summarize' | 'help';

// Keywords in all four launch languages.
const KW: Record<Exclude<Intent, 'help'>, string[]> = {
  passport: ['passport', 'pasaport', 'reisepass', 'pass ', 'جواز'],
  cancel: ['cancel', 'iptal', 'kündig', 'إلغاء', 'الغاء'],
  summarize: ['summar', 'özet', 'zusammenfass', 'لخص', 'ملخص'],
  subscriptions: ['subscription', 'abonelik', 'abo', 'اشتراك'],
  warranties: ['warrant', 'garanti', 'garantie', 'ضمان'],
  payments_month: ['payment', 'ödeme', 'zahlung', 'bill', 'fatura', 'rechnung', 'دفع', 'مدفوعات', 'فاتورة'],
  week: ['week', 'hafta', 'woche', 'أسبوع', 'اسبوع', 'today', 'bugün', 'heute', 'اليوم'],
  expiring: ['expir', 'süresi', 'bitiyor', 'abläuf', 'läuft', 'تنتهي', 'انتهاء'],
};

export function detectIntent(q: string): Intent {
  const s = ` ${q.toLowerCase()} `;
  for (const intent of Object.keys(KW) as (keyof typeof KW)[]) {
    if (KW[intent].some((k) => s.includes(k))) return intent;
  }
  return 'help';
}

type T = (key: string, vars?: Record<string, string | number>) => string;
type Fmt = { date: (iso: string | null) => string; money: (n: number, c: string) => string };

interface Records {
  documents: DocumentRecord[];
  payments: PaymentRecord[];
  reminders: ReminderRecord[];
  expenses: ExpenseRecord[];
  trips: TripRecord[];
}

const monthlyFactor = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 } as const;

/** Deterministic, on-device answers computed only from the user's own records. Nothing is invented. */
export function answerLocally(q: string, r: Records, t: T, f: Fmt): AssistantAnswer {
  const intent = detectIntent(q);
  const out: AssistantAnswer = { facts: [], suggestions: [], sources: [] };
  const docSrc = (d: DocumentRecord) => ({ label: d.title, route: `/document/${d.id}` });

  switch (intent) {
    case 'passport': {
      const pp = r.documents.filter((d) => d.category === 'passport');
      if (!pp.length) {
        out.facts.push(t('ai.noPassport'));
        out.suggestions.push(t('ai.sugAddPassport'));
        break;
      }
      for (const d of pp) {
        const n = daysUntil(d.expiry_date);
        out.facts.push(d.expiry_date ? t('ai.passportExpires', { title: d.title, date: f.date(d.expiry_date), days: n ?? 0 }) : t('ai.noExpiryRecorded', { title: d.title }));
        out.sources.push(docSrc(d));
        if (n != null && n < 180) out.suggestions.push(t('ai.sugRenewPassport'));
      }
      break;
    }
    case 'payments_month': {
      const now = new Date();
      const inMonth = (iso: string) => {
        const d = parseDate(iso);
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      };
      const due = r.payments.filter((p) => p.active && inMonth(p.next_due)).sort((a, b) => a.next_due.localeCompare(b.next_due));
      if (!due.length) out.facts.push(t('ai.noPaymentsMonth'));
      for (const p of due) {
        out.facts.push(t('ai.paymentLine', { name: p.name, amount: f.money(p.amount, p.currency), date: f.date(p.next_due) }));
        out.sources.push({ label: p.name, route: `/payment/edit?id=${p.id}` });
      }
      addTotals(due.map((p) => ({ amount: p.amount, currency: p.currency })), out, t, f, 'ai.totalLine');
      break;
    }
    case 'warranties': {
      const w = r.documents
        .map((d) => ({ d, date: d.warranty_until ?? (d.category === 'warranty' ? d.expiry_date : null) }))
        .filter((x) => x.date && (daysUntil(x.date) ?? -1) >= 0)
        .sort((a, b) => a.date!.localeCompare(b.date!));
      if (!w.length) out.facts.push(t('ai.noWarranties'));
      for (const { d, date } of w.slice(0, 8)) {
        out.facts.push(t('ai.warrantyLine', { title: d.title, date: f.date(date), days: daysUntil(date) ?? 0 }));
        out.sources.push(docSrc(d));
      }
      if (w.some((x) => (daysUntil(x.date) ?? 999) <= 30)) out.suggestions.push(t('ai.sugWarranty'));
      break;
    }
    case 'subscriptions': {
      const subs = r.payments.filter((p) => p.is_subscription && p.active);
      if (!subs.length) {
        out.facts.push(t('ai.noSubscriptions'));
        break;
      }
      for (const p of subs) {
        out.facts.push(t('ai.subLine', { name: p.name, amount: f.money(p.amount, p.currency), interval: t(`money.interval.${p.interval}`) }));
        out.sources.push({ label: p.name, route: `/payment/edit?id=${p.id}` });
      }
      addTotals(subs.map((p) => ({ amount: p.amount * monthlyFactor[p.interval], currency: p.currency })), out, t, f, 'ai.monthlyTotal');
      out.suggestions.push(t('ai.sugReviewSubs'));
      break;
    }
    case 'week': {
      const within = (iso: string | null) => {
        const n = daysUntil(iso);
        return n != null && n >= 0 && n <= 7;
      };
      const rem = r.reminders.filter((x) => !x.done && within(x.due_at));
      const pay = r.payments.filter((p) => p.active && within(p.next_due));
      const trips = r.trips.filter((x) => within(x.depart_date));
      const docs = r.documents.filter((d) => within(d.expiry_date));
      rem.forEach((x) => {
        out.facts.push(t('ai.weekReminder', { title: x.title, date: f.date(x.due_at) }));
        out.sources.push({ label: x.title, route: `/reminder/edit?id=${x.id}` });
      });
      pay.forEach((p) => {
        out.facts.push(t('ai.paymentLine', { name: p.name, amount: f.money(p.amount, p.currency), date: f.date(p.next_due) }));
        out.sources.push({ label: p.name, route: `/payment/edit?id=${p.id}` });
      });
      trips.forEach((x) => {
        out.facts.push(t('ai.weekTrip', { dest: x.destination, date: f.date(x.depart_date) }));
        out.sources.push({ label: x.destination, route: `/trip/${x.id}` });
      });
      docs.forEach((d) => {
        out.facts.push(t('ai.docExpires', { title: d.title, date: f.date(d.expiry_date) }));
        out.sources.push(docSrc(d));
      });
      if (!out.facts.length) out.facts.push(t('ai.weekEmpty'));
      else out.suggestions.push(t('ai.sugWeek'));
      break;
    }
    case 'expiring': {
      const exp = r.documents
        .filter((d) => {
          const n = daysUntil(d.expiry_date);
          return n != null && n <= 90;
        })
        .sort((a, b) => (a.expiry_date ?? '').localeCompare(b.expiry_date ?? ''));
      if (!exp.length) out.facts.push(t('ai.noExpiring'));
      exp.forEach((d) => {
        const n = daysUntil(d.expiry_date)!;
        out.facts.push(n < 0 ? t('ai.docExpired', { title: d.title, date: f.date(d.expiry_date) }) : t('ai.docExpires', { title: d.title, date: f.date(d.expiry_date) }));
        out.sources.push(docSrc(d));
      });
      break;
    }
    case 'cancel': {
      const lower = q.toLowerCase();
      const sub = r.payments.find((p) => lower.includes(p.name.toLowerCase()));
      const name = sub?.name ?? t('ai.serviceName');
      out.draft = t('ai.cancelDraft', { service: name });
      out.facts.push(sub ? t('ai.cancelFor', { name: sub.name }) : t('ai.cancelGeneric'));
      if (sub) out.sources.push({ label: sub.name, route: `/payment/edit?id=${sub.id}` });
      out.suggestions.push(t('ai.cancelNote'));
      break;
    }
    case 'summarize': {
      const withText = r.documents.filter((d) => d.ocr_text).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
      if (!withText.length) {
        out.facts.push(t('ai.summarizeNeedsText'));
        break;
      }
      const d = withText[0];
      out.facts.push(t('ai.summaryOf', { title: d.title }));
      const lines = d.ocr_text!.split(/\n+/).map((s) => s.trim()).filter(Boolean).slice(0, 6);
      out.facts.push(...lines);
      out.sources.push(docSrc(d));
      out.suggestions.push(t('ai.summarizeCloud'));
      break;
    }
    default:
      out.facts.push(t('ai.help'));
  }
  return out;
}

function addTotals(items: { amount: number; currency: string }[], out: AssistantAnswer, t: T, f: Fmt, key: string) {
  if (!items.length) return;
  const by: Record<string, number> = {};
  items.forEach((i) => (by[i.currency] = (by[i.currency] ?? 0) + i.amount));
  out.facts.push(t(key, { total: Object.entries(by).map(([c, n]) => f.money(n, c)).join(' + ') }));
}

/** Compact, minimal context sent to the backend AI (only after consent). No file contents. */
export function buildContext(r: Records) {
  return {
    documents: r.documents.map((d) => ({ id: d.id, title: d.title, category: d.category, expiry_date: d.expiry_date, warranty_until: d.warranty_until, purchase_date: d.purchase_date, amount: d.amount, currency: d.currency, merchant: d.merchant, ocr_excerpt: d.ocr_text?.slice(0, 800) ?? null })),
    payments: r.payments.map((p) => ({ id: p.id, name: p.name, amount: p.amount, currency: p.currency, interval: p.interval, next_due: p.next_due, is_subscription: p.is_subscription, active: p.active })),
    reminders: r.reminders.filter((x) => !x.done).map((x) => ({ id: x.id, title: x.title, kind: x.kind, due_at: x.due_at })),
    trips: r.trips.map((x) => ({ id: x.id, destination: x.destination, depart_date: x.depart_date, return_date: x.return_date })),
    expenses_last_90d: r.expenses.filter((e) => (daysUntil(e.spent_on) ?? -999) >= -90).map((e) => ({ title: e.title, amount: e.amount, currency: e.currency, category: e.category, spent_on: e.spent_on })),
    today: new Date().toISOString().slice(0, 10),
  };
}
