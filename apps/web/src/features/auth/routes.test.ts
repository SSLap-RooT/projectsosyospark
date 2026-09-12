import { describe, expect, it } from 'vitest';
import {
  authPath,
  conversationPath,
  groupChatPath,
  isAuthPublicPath,
  isProtectedPath,
  localeFromPathname,
  messagesTabPath,
  sanitizeReturnUrl,
} from './routes';

describe('auth route helpers', () => {
  it('maps locale-specific auth paths', () => {
    expect(authPath('tr', 'login')).toBe('/giris');
    expect(authPath('en', 'login')).toBe('/en/login');
    expect(authPath('de', 'login')).toBe('/de/anmelden');
    expect(authPath('tr', 'forgotPassword')).toBe('/sifremi-unuttum');
    expect(authPath('tr', 'resetPassword')).toBe('/sifre-sifirla');
    expect(authPath('tr', 'register')).toBe('/kayit');
    expect(authPath('en', 'profileEdit')).toBe('/en/profile/edit');
    expect(authPath('de', 'security')).toBe('/de/einstellungen/sicherheit');
    expect(authPath('tr', 'locationSettings')).toBe('/ayarlar/konum');
    expect(authPath('en', 'locationSettings')).toBe('/en/settings/location');
    expect(authPath('de', 'locationSettings')).toBe('/de/einstellungen/standort');
    expect(authPath('tr', 'onboardingLocation')).toBe('/onboarding/konum');
    expect(authPath('tr', 'campaigns')).toBe('/kampanyalar');
    expect(authPath('tr', 'messages')).toBe('/mesajlar');
    expect(authPath('tr', 'adminChatRules')).toBe('/yonetim/moderasyon/sohbet-kurallari');
    expect(authPath('en', 'adminChatRules')).toBe('/en/admin/moderation/chat-rules');
    expect(authPath('de', 'adminChatRules')).toBe('/de/admin/moderation/chat-regeln');
    expect(authPath('tr', 'appearanceSettings')).toBe('/ayarlar/gorunum');
    expect(authPath('tr', 'explore')).toBe('/kesfet');
    expect(authPath('tr', 'saved')).toBe('/kaydedilenler');
    expect(authPath('tr', 'calendar')).toBe('/takvimim');
    expect(authPath('tr', 'campaignCodes')).toBe('/kampanyalar/kodlarim');
    expect(conversationPath('tr', '11111111-1111-1111-1111-111111111111')).toBe(
      '/mesajlar/sohbet/11111111-1111-1111-1111-111111111111',
    );
    expect(messagesTabPath('en', 'groups')).toBe('/en/messages/groups');
    expect(groupChatPath('tr', 'local-life')).toBe('/gruplar/local-life/sohbet');
    expect(authPath('en', 'registerMember')).toBe('/en/register/member');
    expect(authPath('de', 'registerBusiness')).toBe('/de/registrieren/unternehmen');
  });

  it('detects locale from pathname', () => {
    expect(localeFromPathname('/giris')).toBe('tr');
    expect(localeFromPathname('/en/login')).toBe('en');
    expect(localeFromPathname('/de/anmelden')).toBe('de');
    expect(localeFromPathname('/en/profile/edit/')).toBe('en');
  });

  it('classifies public vs protected auth paths', () => {
    expect(isAuthPublicPath('/giris')).toBe(true);
    expect(isAuthPublicPath('/en/register')).toBe(true);
    expect(isAuthPublicPath('/de/anmelden')).toBe(true);
    expect(isAuthPublicPath('/sifremi-unuttum')).toBe(true);
    expect(isAuthPublicPath('/sifre-sifirla')).toBe(true);
    expect(isAuthPublicPath('/profil')).toBe(false);

    expect(isProtectedPath('/profil')).toBe(true);
    expect(isProtectedPath('/en/settings/security')).toBe(true);
    expect(isProtectedPath('/de/einstellungen/standort')).toBe(true);
    expect(isProtectedPath('/de/onboarding/standort')).toBe(true);
    expect(isAuthPublicPath('/kayit/uye')).toBe(true);
    expect(isAuthPublicPath('/en/register/business')).toBe(true);
    expect(isProtectedPath('/kampanyalar')).toBe(true);
    expect(isProtectedPath('/kesfet')).toBe(true);
    expect(isProtectedPath('/kaydedilenler')).toBe(true);
    expect(isProtectedPath('/takvimim')).toBe(true);
    expect(isProtectedPath('/kampanyalar/kodlarim')).toBe(true);
    expect(isProtectedPath('/mesajlar')).toBe(true);
    expect(isProtectedPath('/ayarlar/gorunum')).toBe(true);
    expect(isProtectedPath('/yonetim/moderasyon/sohbet-kurallari')).toBe(true);
  });

  it('sanitizes return URLs like the API', () => {
    expect(sanitizeReturnUrl('/profil', '/')).toBe('/profil');
    expect(sanitizeReturnUrl('/en/profile?x=1', '/')).toBe('/en/profile?x=1');
    expect(sanitizeReturnUrl('//evil.com', '/safe')).toBe('/safe');
    expect(sanitizeReturnUrl('https://evil.com', '/safe')).toBe('/safe');
    expect(sanitizeReturnUrl('javascript:alert(1)', '/safe')).toBe('/safe');
    expect(sanitizeReturnUrl(null, '/fallback')).toBe('/fallback');
    expect(sanitizeReturnUrl('/\\evil', '/safe')).toBe('/safe');
  });
});
