import { chunkedSecureStorage, supabase } from './supabase';

export interface EmergencyContact {
  name: string;
  phone: string;
  relation: string;
}
export interface EmergencyData {
  full_name: string;
  emergency_number: string;
  contacts: EmergencyContact[];
  blood_type: string;
  allergies: string;
  medications: string;
  conditions: string;
  notes: string;
  share_with_family: boolean;
  updated_at: string | null;
}

export const EMPTY_EMERGENCY: EmergencyData = {
  full_name: '',
  emergency_number: '',
  contacts: [],
  blood_type: '',
  allergies: '',
  medications: '',
  conditions: '',
  notes: '',
  share_with_family: false,
  updated_at: null,
};

const KEY = 'lk_emergency';

/**
 * Emergency info is stored in the device keychain/keystore (encrypted by the
 * OS) so it is available offline and without signing in. With a cloud account
 * it is also synced to the private emergency_info table (RLS: owner only, or
 * family when the user explicitly enables sharing).
 */
export async function loadEmergency(userId: string | null, cloud: boolean): Promise<EmergencyData> {
  let local: EmergencyData = EMPTY_EMERGENCY;
  try {
    const raw = await chunkedSecureStorage.getItem(KEY);
    if (raw) local = { ...EMPTY_EMERGENCY, ...JSON.parse(raw) };
  } catch {
    /* keep empty */
  }
  if (!cloud || !supabase || !userId) return local;
  try {
    const { data } = await supabase.from('emergency_info').select('data,share_with_family,updated_at').eq('user_id', userId).maybeSingle();
    if (data && (!local.updated_at || data.updated_at > local.updated_at)) {
      const remote: EmergencyData = { ...EMPTY_EMERGENCY, ...(data.data as object), share_with_family: data.share_with_family, updated_at: data.updated_at };
      await chunkedSecureStorage.setItem(KEY, JSON.stringify(remote));
      return remote;
    }
  } catch {
    /* offline: local copy is used */
  }
  return local;
}

export async function saveEmergency(d: EmergencyData, userId: string | null, cloud: boolean): Promise<{ synced: boolean }> {
  const next = { ...d, updated_at: new Date().toISOString() };
  await chunkedSecureStorage.setItem(KEY, JSON.stringify(next));
  if (!cloud || !supabase || !userId) return { synced: false };
  const { share_with_family, updated_at, ...data } = next;
  const { error } = await supabase.from('emergency_info').upsert({ user_id: userId, data, share_with_family, updated_at });
  return { synced: !error };
}

export async function clearEmergencyLocal() {
  await chunkedSecureStorage.removeItem(KEY);
}

/** Plain-text card the user can paste into the phone's Medical ID / emergency information. */
export function emergencyText(d: EmergencyData, labels: Record<string, string>): string {
  const lines = [labels.title, d.full_name && `${labels.name}: ${d.full_name}`, d.blood_type && `${labels.blood}: ${d.blood_type}`, d.allergies && `${labels.allergies}: ${d.allergies}`, d.medications && `${labels.medications}: ${d.medications}`, d.conditions && `${labels.conditions}: ${d.conditions}`];
  d.contacts.forEach((c) => lines.push(`${labels.contact}: ${c.name}${c.relation ? ` (${c.relation})` : ''} ${c.phone}`));
  if (d.notes) lines.push(`${labels.notes}: ${d.notes}`);
  return lines.filter(Boolean).join('\n');
}
