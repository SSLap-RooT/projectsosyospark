import { normalizeThemePreference, type ThemePreference } from '@sosyospark/contracts';

export const THEME_COOKIE = 'ss-theme';
export const THEME_STORAGE_KEY = 'ss-theme';
export const THEME_CHROME_LIGHT = '#f3f5f8';
export const THEME_CHROME_DARK = '#121826';

export type { ThemePreference };
export type ResolvedTheme = ThemePreference;

export const THEME_BOOTSTRAP_SCRIPT = `(function(){
  try {
    var key = '${THEME_STORAGE_KEY}';
    var pref = null;
    try { pref = localStorage.getItem(key); } catch (e) {}
    if (!pref) {
      var match = document.cookie.match(/(?:^|; )${THEME_COOKIE}=([^;]*)/);
      pref = match ? decodeURIComponent(match[1]) : 'light';
    }
    var theme = pref === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.colorScheme = theme;
    var chrome = document.querySelector('meta[name="theme-color"]');
    if (chrome) chrome.setAttribute('content', theme === 'dark' ? '${THEME_CHROME_DARK}' : '${THEME_CHROME_LIGHT}');
  } catch (e) {}
})();`;

export function resolveTheme(preference: ThemePreference): ResolvedTheme {
  return normalizeThemePreference(preference);
}

export function persistThemePreference(preference: ThemePreference): void {
  const next = normalizeThemePreference(preference);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // ignore quota / private mode
  }
  document.cookie = `${THEME_COOKIE}=${encodeURIComponent(next)}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

export function readStoredThemePreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // ignore
  }
  if (typeof document !== 'undefined') {
    const match = document.cookie.match(/(?:^|; )ss-theme=([^;]*)/);
    const value = match?.[1] ? decodeURIComponent(match[1]) : '';
    if (value === 'light' || value === 'dark') return value;
  }
  return 'light';
}

export function applyThemeChrome(theme: ResolvedTheme): void {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? THEME_CHROME_DARK : THEME_CHROME_LIGHT);
  }
}
