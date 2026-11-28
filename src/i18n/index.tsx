import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Alert, I18nManager } from 'react-native';
import * as Localization from 'expo-localization';
import en from './en';
import tr from './tr';
import de from './de';
import ar from './ar';

/** To add a language: create a dictionary file with the same keys as en.ts and register it here. */
export const DICTIONARIES = { en, tr, de, ar } as const;
export type Lang = keyof typeof DICTIONARIES;
export const LANGUAGES: { code: Lang; native: string; rtl: boolean; locale: string }[] = [
  { code: 'en', native: 'English', rtl: false, locale: 'en-US' },
  { code: 'tr', native: 'Türkçe', rtl: false, locale: 'tr-TR' },
  { code: 'de', native: 'Deutsch', rtl: false, locale: 'de-DE' },
  { code: 'ar', native: 'العربية', rtl: true, locale: 'ar' },
];

type Dict = { [k: string]: string | Dict };

function lookup(dict: Dict, key: string): string | undefined {
  let cur: string | Dict | undefined = dict;
  for (const part of key.split('.')) {
    if (cur == null || typeof cur === 'string') return undefined;
    cur = cur[part];
  }
  return typeof cur === 'string' ? cur : undefined;
}

export function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  const raw = lookup(DICTIONARIES[lang] as Dict, key) ?? lookup(en as Dict, key) ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (_, v) => (vars[v] != null ? String(vars[v]) : `{${v}}`));
}

export function suggestedDeviceLanguage(): Lang {
  const codes = Localization.getLocales().map((l) => l.languageCode ?? '');
  return (codes.find((c) => c in DICTIONARIES) as Lang) ?? 'en';
}

interface I18nCtx {
  lang: Lang;
  locale: string;
  isRTL: boolean;
  t: (key: string, vars?: Record<string, string | number>) => string;
  setLang: (l: Lang) => void;
  formatDate: (iso: string | null | undefined, opts?: Intl.DateTimeFormatOptions) => string;
  formatMoney: (amount: number, currency: string) => string;
}

const Ctx = createContext<I18nCtx | null>(null);

export function I18nProvider({ initial, onChange, children }: { initial: Lang; onChange?: (l: Lang) => void; children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial);
  const meta = LANGUAGES.find((l) => l.code === lang)!;

  const setLang = useCallback(
    (l: Lang) => {
      const next = LANGUAGES.find((x) => x.code === l)!;
      setLangState(l);
      onChange?.(l);
      // Layout direction is applied natively and needs an app restart to take effect.
      if (next.rtl !== I18nManager.isRTL) {
        I18nManager.allowRTL(next.rtl);
        I18nManager.forceRTL(next.rtl);
        Alert.alert(translate(l, 'settings.restartTitle'), translate(l, 'settings.restartBody'));
      }
    },
    [onChange],
  );

  const value = useMemo<I18nCtx>(
    () => ({
      lang,
      locale: meta.locale,
      isRTL: meta.rtl,
      t: (key, vars) => translate(lang, key, vars),
      setLang,
      formatDate: (iso, opts) => {
        if (!iso) return '—';
        const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
        if (isNaN(d.getTime())) return '—';
        try {
          return d.toLocaleDateString(meta.locale, opts ?? { day: 'numeric', month: 'short', year: 'numeric' });
        } catch {
          return iso.slice(0, 10);
        }
      },
      formatMoney: (amount, currency) => {
        try {
          return new Intl.NumberFormat(meta.locale, { style: 'currency', currency }).format(amount);
        } catch {
          return `${amount.toFixed(2)} ${currency}`;
        }
      },
    }),
    [lang, meta, setLang],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useI18n outside provider');
  return c;
}
