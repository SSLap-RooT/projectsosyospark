import { describe, expect, it } from 'vitest';
import { normalizeThemePreference, themePreferenceSchema } from '@sosyospark/contracts';
import { resolveTheme } from './theme';

describe('theme preference', () => {
  it('accepts only light and dark', () => {
    expect(themePreferenceSchema.parse('light')).toBe('light');
    expect(themePreferenceSchema.parse('dark')).toBe('dark');
    expect(themePreferenceSchema.safeParse('system').success).toBe(false);
  });

  it('coerces legacy system values to light', () => {
    expect(normalizeThemePreference('system')).toBe('light');
    expect(normalizeThemePreference('dark')).toBe('dark');
    expect(normalizeThemePreference(undefined)).toBe('light');
  });

  it('resolves stored preference without following the OS', () => {
    expect(resolveTheme('light')).toBe('light');
    expect(resolveTheme('dark')).toBe('dark');
  });
});
