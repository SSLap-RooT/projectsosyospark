'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { ThemePreference } from '@sosyospark/contracts';
import { updateProfile } from '../auth/api';
import {
  applyThemeChrome,
  persistThemePreference,
  readStoredThemePreference,
  resolveTheme,
  type ResolvedTheme,
} from './theme';

interface ThemeContextValue {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  setPreference: (preference: ThemePreference) => void;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyDocumentTheme(preference: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(preference);
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  persistThemePreference(resolved);
  applyThemeChrome(resolved);
  return resolved;
}

export function ThemeProvider({
  children,
  initialPreference,
  persistRemote = false,
}: {
  children: ReactNode;
  initialPreference?: ThemePreference;
  persistRemote?: boolean;
}) {
  const [preference, setPreferenceState] = useState<ThemePreference>(
    initialPreference === 'dark' ? 'dark' : 'light',
  );

  useEffect(() => {
    const stored = readStoredThemePreference();
    const next = stored || (initialPreference === 'dark' ? 'dark' : 'light');
    setPreferenceState(next);
    applyDocumentTheme(next);
  }, [initialPreference]);

  const setPreference = useCallback(
    (next: ThemePreference) => {
      const resolved = next === 'dark' ? 'dark' : 'light';
      setPreferenceState(resolved);
      applyDocumentTheme(resolved);
      if (persistRemote) {
        void updateProfile({ themePreference: resolved }).catch(() => undefined);
      }
    },
    [persistRemote],
  );

  const toggle = useCallback(() => {
    setPreference(preference === 'dark' ? 'light' : 'dark');
  }, [preference, setPreference]);

  const value = useMemo(
    () => ({
      preference,
      resolved: resolveTheme(preference),
      setPreference,
      toggle,
    }),
    [preference, setPreference, toggle],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) {
    return {
      preference: 'light',
      resolved: 'light',
      setPreference: () => undefined,
      toggle: () => undefined,
    };
  }
  return value;
}
