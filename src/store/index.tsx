import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import type { Session } from '@supabase/supabase-js';
import { cloudEnabled, supabase, DOCUMENT_BUCKET } from '../lib/supabase';
import { nowISO, uuid } from '../lib/id';
import { cancelAll, cancelReminder } from '../lib/notifications';
import { clearEmergencyLocal } from '../lib/emergency';
import { REWARD_RULES, RewardType } from '../lib/rewarded';
import {
  COLLECTIONS,
  CollectionName,
  Collections,
  FREE_LIMITS,
  PREMIUM_LIMITS,
  Preferences,
} from './types';

export type Mode = 'none' | 'local' | 'cloud';

const PREFS_KEY = 'lk:prefs';
const MODE_KEY = 'lk:mode';
const LOCAL_PROFILE_KEY = 'lk:local-profile';
const AI_USAGE_KEY = 'lk:ai-usage';
const REWARDS_KEY = 'lk:rewards';

export interface Rewards {
  aiToday: number;
  docBonus: number;
  adsToday: number;
}
const NO_REWARDS: Rewards = { aiToday: 0, docBonus: 0, adsToday: 0 };
const todayKey = () => new Date().toISOString().slice(0, 10);
const LOCAL_UID = 'local';

export const DEFAULT_PREFS: Preferences = {
  language: 'en',
  currency: 'USD',
  notifications_enabled: true,
  default_reminder_days: [30, 7, 1],
  ai_consent: false,
  onboarded: false,
};

export interface Profile {
  full_name: string;
  email: string | null;
}

type Data = { [K in CollectionName]: Collections[K][] };
const emptyData = (): Data => ({
  documents: [],
  reminders: [],
  recurring_payments: [],
  expenses: [],
  trips: [],
  notifications: [],
  user_activity: [],
});

const key = (uid: string, name: string) => `lk:${uid}:${name}`;

interface StoreCtx {
  ready: boolean;
  mode: Mode;
  session: Session | null;
  userId: string | null;
  profile: Profile;
  prefs: Preferences;
  data: Data;
  loading: boolean;
  error: string | null;
  isPremium: boolean;
  limits: typeof FREE_LIMITS;
  rewards: Rewards;
  refreshRewards: () => Promise<void>;
  /** Records a reward after AdMob reported EARNED_REWARD. Returns true once credited. */
  creditReward: (type: RewardType) => Promise<boolean>;
  setPrefs: (p: Partial<Preferences>) => Promise<void>;
  startLocal: (name: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name: string) => Promise<{ needsVerification: boolean }>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (p: Partial<Profile>) => Promise<void>;
  refresh: () => Promise<void>;
  save: <K extends CollectionName>(name: K, rec: Partial<Collections[K]> & { id?: string }, activityLabel?: string) => Promise<Collections[K]>;
  remove: <K extends CollectionName>(name: K, id: string, activityLabel?: string) => Promise<void>;
  canAdd: (name: 'documents' | 'reminders' | 'recurring_payments') => boolean;
  aiUsedToday: () => Promise<number>;
  recordAiUse: () => Promise<void>;
  exportData: () => Promise<string>;
  deleteAccount: () => Promise<void>;
}

const Ctx = createContext<StoreCtx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>('none');
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile>({ full_name: '', email: null });
  const [prefs, setPrefsState] = useState<Preferences>(DEFAULT_PREFS);
  const [data, setData] = useState<Data>(emptyData);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Premium is ONLY taken from the server-side subscriptions table (written by
  // verify-purchase / payment-webhook after verification). Never from the device.
  const [isPremium, setIsPremium] = useState(false);
  const dataRef = useRef(data);
  dataRef.current = data;

  const userId = mode === 'local' ? LOCAL_UID : session?.user.id ?? null;

  // ---------- boot ----------
  useEffect(() => {
    (async () => {
      const [p, m, lp] = await Promise.all([AsyncStorage.getItem(PREFS_KEY), AsyncStorage.getItem(MODE_KEY), AsyncStorage.getItem(LOCAL_PROFILE_KEY)]);
      if (p) setPrefsState({ ...DEFAULT_PREFS, ...JSON.parse(p) });
      if (m === 'local') {
        setMode('local');
        if (lp) setProfile(JSON.parse(lp));
      }
      if (supabase) {
        const { data: s } = await supabase.auth.getSession();
        if (s.session) {
          setSession(s.session);
          setMode('cloud');
        }
        supabase.auth.onAuthStateChange((_e, sess) => {
          setSession(sess);
          setMode((cur) => (sess ? 'cloud' : cur === 'cloud' ? 'none' : cur));
        });
      }
      setReady(true);
    })().catch(() => setReady(true));
  }, []);

  // ---------- loading data ----------
  const refresh = useCallback(async () => {
    if (!userId) {
      setData(emptyData());
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = emptyData();
      if (mode === 'local') {
        const pairs = await AsyncStorage.multiGet(COLLECTIONS.map((c) => key(userId, c)));
        pairs.forEach(([k, v], i) => {
          (next as any)[COLLECTIONS[i]] = v ? JSON.parse(v) : [];
        });
      } else if (supabase) {
        const results = await Promise.all(
          COLLECTIONS.map((c) => supabase!.from(c).select('*').order('created_at', { ascending: false }).limit(c === 'user_activity' ? 50 : 500)),
        );
        results.forEach((r, i) => {
          if (r.error) throw r.error;
          (next as any)[COLLECTIONS[i]] = r.data ?? [];
        });
        const prof = await supabase.from('profiles').select('full_name,email').eq('id', userId).maybeSingle();
        if (prof.data) setProfile({ full_name: prof.data.full_name ?? '', email: prof.data.email ?? session?.user.email ?? null });
        const sub = await supabase.from('subscriptions').select('status,current_period_end').eq('user_id', userId).maybeSingle();
        // Same rule as public.is_premium() on the server ('cancelled' = auto-renew off, still paid).
        setIsPremium(!!sub.data && ['active', 'grace', 'cancelled'].includes(sub.data.status) && new Date(sub.data.current_period_end) > new Date());
        const pr = await supabase.from('user_preferences').select('*').eq('user_id', userId).maybeSingle();
        if (pr.data) {
          const merged = { ...DEFAULT_PREFS, ...prefs, ...pickPrefs(pr.data), onboarded: true };
          setPrefsState(merged);
          await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(merged));
        }
      }
      setData(next);
    } catch (e: any) {
      setError(e?.message ?? 'load_failed');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, mode]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // ---------- prefs ----------
  const setPrefs = useCallback(
    async (p: Partial<Preferences>) => {
      const merged = { ...prefs, ...p };
      setPrefsState(merged);
      await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(merged));
      if (mode === 'cloud' && supabase && userId) {
        const { onboarded, ...rest } = merged;
        await supabase.from('user_preferences').upsert({ user_id: userId, ...rest, updated_at: nowISO() });
      }
    },
    [prefs, mode, userId],
  );

  // ---------- auth ----------
  const startLocal = useCallback(async (name: string) => {
    const prof = { full_name: name.trim(), email: null };
    await AsyncStorage.multiSet([
      [MODE_KEY, 'local'],
      [LOCAL_PROFILE_KEY, JSON.stringify(prof)],
    ]);
    setProfile(prof);
    setMode('local');
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error('cloud_disabled');
    const { error: e } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (e) throw e;
    await AsyncStorage.removeItem(MODE_KEY);
  }, []);

  const signUp = useCallback(async (email: string, password: string, name: string) => {
    if (!supabase) throw new Error('cloud_disabled');
    const { data: d, error: e } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: name.trim() } },
    });
    if (e) throw e;
    return { needsVerification: !d.session };
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    if (!supabase) throw new Error('cloud_disabled');
    const { error: e } = await supabase.auth.resetPasswordForEmail(email.trim());
    if (e) throw e;
  }, []);

  const signOut = useCallback(async () => {
    if (mode === 'cloud' && supabase) {
      await supabase.auth.signOut();
      await clearEmergencyLocal(); // a different person may sign in on this phone
    }
    await AsyncStorage.removeItem(MODE_KEY);
    await cancelAll();
    setMode('none');
    setSession(null);
    setData(emptyData());
    setIsPremium(false);
  }, [mode]);

  const updateProfile = useCallback(
    async (p: Partial<Profile>) => {
      const next = { ...profile, ...p };
      setProfile(next);
      if (mode === 'local') await AsyncStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(next));
      else if (supabase && userId) {
        const { error: e } = await supabase.from('profiles').update({ full_name: next.full_name }).eq('id', userId);
        if (e) throw e;
      }
    },
    [profile, mode, userId],
  );

  // ---------- CRUD ----------
  const persistLocal = useCallback(async (name: CollectionName, list: any[]) => {
    if (!userId) return;
    await AsyncStorage.setItem(key(userId, name), JSON.stringify(list));
  }, [userId]);

  const logActivity = useCallback(
    async (action: 'created' | 'updated' | 'deleted' | 'completed', entity: string, label: string) => {
      if (!userId || entity === 'user_activity' || entity === 'notifications') return;
      const rec = { id: uuid(), action, entity, label, created_at: nowISO(), updated_at: nowISO() };
      const list = [rec, ...dataRef.current.user_activity].slice(0, 100);
      setData((d) => ({ ...d, user_activity: list as any }));
      if (mode === 'local') await persistLocal('user_activity', list);
      else if (supabase) await supabase.from('user_activity').insert({ ...rec, user_id: userId });
    },
    [userId, mode, persistLocal],
  );

  const save = useCallback(
    async <K extends CollectionName>(name: K, rec: Partial<Collections[K]> & { id?: string }, activityLabel?: string) => {
      if (!userId) throw new Error('not_signed_in');
      const list = dataRef.current[name] as any[];
      const existing = rec.id ? list.find((x) => x.id === rec.id) : undefined;
      const full = {
        ...(existing ?? {}),
        ...rec,
        id: rec.id ?? uuid(),
        created_at: existing?.created_at ?? nowISO(),
        updated_at: nowISO(),
      } as Collections[K];
      if (mode === 'cloud' && supabase) {
        const { error: e } = await supabase.from(name).upsert({ ...(full as any), user_id: userId });
        if (e) throw e;
      }
      const nextList = existing ? list.map((x) => (x.id === full.id ? full : x)) : [full, ...list];
      setData((d) => ({ ...d, [name]: nextList }));
      if (mode === 'local') await persistLocal(name, nextList);
      if (activityLabel) await logActivity(existing ? 'updated' : 'created', name, activityLabel);
      return full;
    },
    [userId, mode, persistLocal, logActivity],
  );

  const remove = useCallback(
    async <K extends CollectionName>(name: K, id: string, activityLabel?: string) => {
      if (!userId) return;
      const list = dataRef.current[name] as any[];
      const target = list.find((x) => x.id === id);
      if (name === 'reminders' && target) await cancelReminder(target);
      if (name === 'documents' && target) await deleteDocumentFiles(target, mode);
      if (mode === 'cloud' && supabase) {
        const { error: e } = await supabase.from(name).delete().eq('id', id);
        if (e) throw e;
      }
      const nextList = list.filter((x) => x.id !== id);
      setData((d) => ({ ...d, [name]: nextList }));
      if (mode === 'local') await persistLocal(name, nextList);
      if (activityLabel) await logActivity('deleted', name, activityLabel);
    },
    [userId, mode, persistLocal, logActivity],
  );

  // ---------- rewarded-ad credits ----------
  const [rewards, setRewards] = useState<Rewards>(NO_REWARDS);
  const refreshRewards = useCallback(async () => {
    if (mode === 'cloud' && supabase && userId) {
      const { data: r } = await supabase.rpc('my_rewards');
      const row = Array.isArray(r) ? r[0] : r;
      setRewards(row ? { aiToday: row.ai_today ?? 0, docBonus: row.doc_bonus ?? 0, adsToday: row.ads_today ?? 0 } : NO_REWARDS);
    } else if (mode === 'local') {
      const raw = await AsyncStorage.getItem(REWARDS_KEY);
      const r = raw ? JSON.parse(raw) : null;
      setRewards(r ? { docBonus: r.docBonus ?? 0, aiToday: r.day === todayKey() ? r.aiToday : 0, adsToday: r.day === todayKey() ? r.adsToday : 0 } : NO_REWARDS);
    } else setRewards(NO_REWARDS);
  }, [mode, userId]);
  useEffect(() => {
    refreshRewards().catch(() => {});
  }, [refreshRewards]);

  const creditReward = useCallback(
    async (type: RewardType) => {
      if (mode === 'cloud' && supabase) {
        // The server credits the reward when Google's SSV callback arrives; wait for it.
        const before = rewards.adsToday;
        for (let i = 0; i < 10; i++) {
          await new Promise((r) => setTimeout(r, 1500));
          const { data: r } = await supabase.rpc('my_rewards');
          const row = Array.isArray(r) ? r[0] : r;
          if (row && row.ads_today > before) {
            setRewards({ aiToday: row.ai_today, docBonus: row.doc_bonus, adsToday: row.ads_today });
            return true;
          }
        }
        return false;
      }
      if (rewards.adsToday >= REWARD_RULES.maxAdsPerDay) return false;
      const next: Rewards = {
        adsToday: rewards.adsToday + 1,
        aiToday: rewards.aiToday + (type === 'ai' ? REWARD_RULES.ai : 0),
        docBonus: Math.min(REWARD_RULES.maxDocBonus, rewards.docBonus + (type === 'docs' ? REWARD_RULES.docs : 0)),
      };
      await AsyncStorage.setItem(REWARDS_KEY, JSON.stringify({ ...next, day: todayKey() }));
      setRewards(next);
      return true;
    },
    [mode, rewards],
  );

  const base = isPremium ? PREMIUM_LIMITS : FREE_LIMITS;
  const limits = useMemo(() => (isPremium ? base : { ...base, documents: base.documents + rewards.docBonus, ai_per_day: base.ai_per_day + rewards.aiToday }), [isPremium, base, rewards]);
  const canAdd = useCallback(
    (name: 'documents' | 'reminders' | 'recurring_payments') => {
      const active = name === 'reminders' ? data.reminders.filter((r) => !r.done).length : data[name].length;
      return active < limits[name];
    },
    [data, limits],
  );

  const aiUsedToday = useCallback(async () => {
    const raw = await AsyncStorage.getItem(AI_USAGE_KEY);
    const today = new Date().toISOString().slice(0, 10);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed?.day === today ? (parsed.count as number) : 0;
  }, []);
  const recordAiUse = useCallback(async () => {
    const today = new Date().toISOString().slice(0, 10);
    const n = (await aiUsedToday()) + 1;
    await AsyncStorage.setItem(AI_USAGE_KEY, JSON.stringify({ day: today, count: n }));
  }, [aiUsedToday]);

  const exportData = useCallback(async () => {
    const payload = {
      app: 'LIFEKEY',
      exported_at: nowISO(),
      profile,
      preferences: prefs,
      ...dataRef.current,
    };
    const path = `${FileSystem.cacheDirectory}lifekey-export-${Date.now()}.json`;
    await FileSystem.writeAsStringAsync(path, JSON.stringify(payload, null, 2));
    return path;
  }, [profile, prefs]);

  const deleteAccount = useCallback(async () => {
    await cancelAll();
    await clearEmergencyLocal();
    if (mode === 'cloud' && supabase) {
      // Server-side function deletes storage objects, all rows (cascade) and the auth user.
      const { error: e } = await supabase.functions.invoke('delete-account', { body: {} });
      if (e) throw e;
      await supabase.auth.signOut();
    } else if (userId) {
      for (const d of dataRef.current.documents) await deleteDocumentFiles(d, 'local');
      await AsyncStorage.multiRemove([...COLLECTIONS.map((c) => key(userId, c)), LOCAL_PROFILE_KEY, MODE_KEY, AI_USAGE_KEY, REWARDS_KEY]);
    }
    setData(emptyData());
    setMode('none');
    setSession(null);
    setProfile({ full_name: '', email: null });
  }, [mode, userId]);

  const value = useMemo<StoreCtx>(
    () => ({
      ready,
      mode,
      session,
      userId,
      profile: { ...profile, email: profile.email ?? session?.user.email ?? null, full_name: profile.full_name || (session?.user.user_metadata?.full_name ?? '') },
      prefs,
      data,
      loading,
      error,
      isPremium,
      limits,
      rewards,
      refreshRewards,
      creditReward,
      setPrefs,
      startLocal,
      signIn,
      signUp,
      resetPassword,
      signOut,
      updateProfile,
      refresh,
      save,
      remove,
      canAdd,
      aiUsedToday,
      recordAiUse,
      exportData,
      deleteAccount,
    }),
    [ready, mode, session, userId, profile, prefs, data, loading, error, isPremium, limits, rewards, refreshRewards, creditReward, setPrefs, startLocal, signIn, signUp, resetPassword, signOut, updateProfile, refresh, save, remove, canAdd, aiUsedToday, recordAiUse, exportData, deleteAccount],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function pickPrefs(row: any): Partial<Preferences> {
  const out: Partial<Preferences> = {};
  if (row.language) out.language = row.language;
  if (row.currency) out.currency = row.currency;
  if (typeof row.notifications_enabled === 'boolean') out.notifications_enabled = row.notifications_enabled;
  if (Array.isArray(row.default_reminder_days)) out.default_reminder_days = row.default_reminder_days;
  if (typeof row.ai_consent === 'boolean') out.ai_consent = row.ai_consent;
  return out;
}

async function deleteDocumentFiles(doc: any, mode: Mode) {
  if (doc.file_uri && doc.file_uri.startsWith(FileSystem.documentDirectory ?? '__')) {
    await FileSystem.deleteAsync(doc.file_uri, { idempotent: true });
  }
  if (mode === 'cloud' && supabase && doc.storage_path) {
    await supabase.storage.from(DOCUMENT_BUCKET).remove([doc.storage_path]);
  }
}

export function useStore() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useStore outside provider');
  return c;
}

export { cloudEnabled };
