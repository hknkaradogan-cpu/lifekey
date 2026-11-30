import { daysUntil, parseDate } from './id';
import type { DocumentRecord, TripRecord } from '../store/types';

type T = (key: string, vars?: Record<string, string | number>) => string;

export interface TripCheck {
  key: string;
  label: string;
  detail: string;
  ok: boolean;
  warn: boolean;
}

/**
 * Status checks computed only from the user's own records.
 * LIFEKEY never states visa or entry rules itself — the visa check is
 * "complete" only when the user has recorded an official source and the
 * date they verified it.
 */
export function tripChecks(trip: TripRecord, docs: DocumentRecord[], t: T): TripCheck[] {
  const passport = docs.find((d) => d.id === trip.passport_doc_id) ?? docs.find((d) => d.category === 'passport');
  const insurance = docs.find((d) => d.id === trip.insurance_doc_id);
  const out: TripCheck[] = [];

  if (!passport) out.push({ key: 'passport', label: t('travel.passport'), detail: t('travel.passportMissing'), ok: false, warn: true });
  else if (!passport.expiry_date) out.push({ key: 'passport', label: t('travel.passport'), detail: t('travel.passportNoDate'), ok: false, warn: true });
  else {
    const left = daysUntil(passport.expiry_date) ?? 0;
    const end = parseDate(trip.return_date ?? trip.depart_date);
    const exp = parseDate(passport.expiry_date);
    const monthsAfterTrip = (exp.getTime() - end.getTime()) / (86400000 * 30.4);
    if (exp < end) out.push({ key: 'passport', label: t('travel.passport'), detail: t('travel.passportExpiresBefore'), ok: false, warn: true });
    else if (monthsAfterTrip < 6) out.push({ key: 'passport', label: t('travel.passport'), detail: t('travel.passportUnder6', { days: left }), ok: false, warn: true });
    else out.push({ key: 'passport', label: t('travel.passportValid'), detail: t('travel.daysLeft', { n: left }), ok: true, warn: false });
  }

  if (!insurance) out.push({ key: 'insurance', label: t('travel.insurance'), detail: t('travel.insuranceMissing'), ok: false, warn: false });
  else {
    const covers = !insurance.expiry_date || parseDate(insurance.expiry_date) >= parseDate(trip.return_date ?? trip.depart_date);
    out.push({ key: 'insurance', label: t('travel.insurance'), detail: covers ? t('travel.insuranceOk') : t('travel.insuranceEnds'), ok: covers, warn: !covers });
  }

  if (trip.requirements_source_url && trip.requirements_verified_on)
    out.push({ key: 'visa', label: t('travel.visa'), detail: t('travel.visaVerified', { date: trip.requirements_verified_on }), ok: true, warn: false });
  else out.push({ key: 'visa', label: t('travel.visa'), detail: t('travel.visaUnverified'), ok: false, warn: false });

  return out;
}

/** Official starting points. LIFEKEY links to them; it does not copy their rules. */
export const OFFICIAL_SOURCES = [
  { label: 'IATA Travel Centre', url: 'https://www.iatatravelcentre.com/' },
  { label: 'EU — Travel in Europe (ETIAS / EES)', url: 'https://travel-europe.europa.eu/' },
  { label: 'T.C. Dışişleri Bakanlığı — Vize bilgisi', url: 'https://www.mfa.gov.tr/' },
  { label: 'U.S. State Dept — Travel.State.Gov', url: 'https://travel.state.gov/' },
  { label: 'GOV.UK — Foreign travel advice', url: 'https://www.gov.uk/foreign-travel-advice' },
  { label: 'Auswärtiges Amt — Reise & Sicherheit', url: 'https://www.auswaertiges-amt.de/' },
];

export const DEFAULT_CHECKLIST_KEYS = ['passport', 'visa', 'insurance', 'tickets', 'accommodation', 'currency', 'adapter', 'medication', 'emergency', 'notifyBank'];
