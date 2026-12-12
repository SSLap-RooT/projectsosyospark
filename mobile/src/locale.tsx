import React, { createContext, useContext, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { catalogs, type Locale } from './catalog';
import { featureCopy } from './feature-copy';

export type { Locale } from './catalog';
let activeLocale: Locale = 'tr';
export const currentLocale = () => activeLocale;
const Language = createContext<{ locale: Locale; setLocale: (locale: Locale) => void }>({
  locale: 'tr',
  setLocale: () => {},
});
const strings = (value: unknown, prefix = '', result = new Map<string, string>()) => {
  if (typeof value === 'string') result.set(prefix, value);
  else if (value && typeof value === 'object')
    for (const [key, child] of Object.entries(value)) strings(child, `${prefix}.${key}`, result);
  return result;
};
const flattened = Object.fromEntries(
  Object.entries(catalogs).map(([key, value]) => [
    key,
    strings({
      ...value,
      surfaces: Object.fromEntries(
        Object.entries(featureCopy).map(([name, copy]) => [name, copy[key as Locale]]),
      ),
    }),
  ]),
);
const translations = new Map<string, string>();
for (const [key, value] of flattened.tr!) translations.set(value, key);
export function translate(text: string): string {
  if (activeLocale === 'tr') return text;
  const key = translations.get(text);
  return key ? (flattened[activeLocale]!.get(key) ?? text) : text;
}
export const dateLocale = () => ({ tr: 'tr-TR', en: 'en-GB', de: 'de-DE' })[activeLocale];
export function LocaleProvider({ children }: React.PropsWithChildren) {
  const [locale, update] = useState<Locale>('tr');
  useEffect(() => {
    void SecureStore.getItemAsync('sosyospark.locale')
      .then((saved) => {
        if (saved === 'tr' || saved === 'en' || saved === 'de') {
          activeLocale = saved;
          update(saved);
        }
      })
      .catch(() => {});
  }, []);
  const setLocale = (value: Locale) => {
    activeLocale = value;
    update(value);
    void SecureStore.setItemAsync('sosyospark.locale', value).catch(() => {});
  };
  return <Language.Provider value={{ locale, setLocale }}>{children}</Language.Provider>;
}
export const useLocale = () => useContext(Language);
export const useMessages = () => catalogs[useLocale().locale];
export function useFeatureCopy<K extends keyof typeof featureCopy>(
  name: K,
): (typeof featureCopy)[K][Locale] {
  return featureCopy[name][useLocale().locale] as (typeof featureCopy)[K][Locale];
}
