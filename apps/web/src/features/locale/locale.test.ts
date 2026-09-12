import { describe, expect, it } from 'vitest';
import { buildDistrictPath, defaultLocale, getMessages, isLocale, localePathPrefix } from './index';

describe('locale routing and messages', () => {
  it('uses Turkish as default without URL prefix', () => {
    expect(defaultLocale).toBe('tr');
    expect(localePathPrefix('tr')).toBe('');
    expect(buildDistrictPath('tr', 'antalya', 'muratpasa')).toBe('/antalya/muratpasa');
    expect(buildDistrictPath('en', 'antalya', 'muratpasa')).toBe('/en/antalya/muratpasa');
    expect(buildDistrictPath('de', 'antalya', 'muratpasa')).toBe('/de/antalya/muratpasa');
  });

  it('rejects invalid locale codes', () => {
    expect(isLocale('tr')).toBe(true);
    expect(isLocale('en')).toBe(true);
    expect(isLocale('de')).toBe(true);
    expect(isLocale('fr')).toBe(false);
  });

  it('returns localized navigation labels', () => {
    expect(getMessages('tr').mobileNav.home).toBe('Ana Sayfa');
    expect(getMessages('en').mobileNav.home).toBe('Home');
    expect(getMessages('de').mobileNav.home).toBe('Startseite');
    expect(getMessages('tr').infraUnavailable).toContain('erişilemiyor');
  });

  it('includes auth and profile message catalogs', () => {
    expect(getMessages('tr').auth.loginTitle).toBe('Giriş yap');
    expect(getMessages('en').auth.loginTitle).toBe('Log in');
    expect(getMessages('de').auth.loginTitle).toBe('Anmelden');
    expect(getMessages('tr').profile.title).toBe('Profil');
    expect(getMessages('en').onboarding.submit).toBe('Save location');
    expect(getMessages('de').locationSettings.title).toBe('Standort');
  });
});
