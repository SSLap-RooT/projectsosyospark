'use client';

import { useEffect } from 'react';
import type { Locale } from './locales';

export function HtmlLang({ locale }: { locale: Locale }) {
  useEffect(() => {
    document.documentElement.lang = locale;
    return () => {
      document.documentElement.lang = 'tr';
    };
  }, [locale]);

  return null;
}
