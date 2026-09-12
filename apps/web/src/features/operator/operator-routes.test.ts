import { describe, expect, it } from 'vitest';
import {
  isAdsCreateExtra,
  isAuctionBidsExtra,
  isCampaignRedeemExtra,
  isOperatorSectionAllowed,
  isUuidExtra,
  operatorAdsCreatePath,
  operatorAuctionBidsPath,
  operatorCampaignRedeemPath,
  operatorNav,
  operatorPathForMemberRoute,
  operatorSectionPath,
  operatorSettingsPath,
  operatorSystemMessagePath,
  parseOperatorRoute,
  parseOperatorSettingsSection,
} from './operator-routes';

describe('operator routes', () => {
  it('keeps business navigation as a single source of truth', () => {
    expect(operatorNav('business')).toEqual([
      'home',
      'profile',
      'posts',
      'announcements',
      'menu',
      'facilities',
      'gallery',
      'campaigns',
      'ads',
      'auctions',
      'hosting',
      'wallet',
      'staff',
      'messages',
      'notifications',
      'settings',
    ]);
    expect(operatorSectionPath('tr', 'business', 'posts')).toBe('/isletme-paneli/gonderiler');
    expect(operatorAdsCreatePath('tr', 'business')).toBe('/isletme-paneli/reklamlar/olustur');
    expect(operatorCampaignRedeemPath('tr', 'business')).toBe('/isletme-paneli/kampanyalar/kod');
    expect(operatorAuctionBidsPath('tr', 'business')).toBe('/isletme-paneli/ihaleler/tekliflerim');
  });

  it('does not give institutions business-only modules', () => {
    expect(isOperatorSectionAllowed('institution', 'ads')).toBe(false);
    expect(isOperatorSectionAllowed('institution', 'events')).toBe(true);
    expect(parseOperatorRoute(['reklamlar'])).toEqual({ section: 'ads', extra: [] });
  });

  it('rejects unknown segments instead of silently showing home', () => {
    expect(parseOperatorRoute(['not-a-section'])).toBeNull();
    expect(parseOperatorRoute(undefined)).toEqual({ section: 'home', extra: [] });
  });

  it('parses nested operator actions', () => {
    expect(isAdsCreateExtra('tr', ['olustur'])).toBe(true);
    expect(isCampaignRedeemExtra('en', ['redeem'])).toBe(true);
    expect(isAuctionBidsExtra('de', ['meine-angebote'])).toBe(true);
    expect(isUuidExtra(['7a4fb8f6-4767-4eda-af66-77b0aeeb9371'])).toBe(true);
    expect(isUuidExtra(['manage'])).toBe(false);
  });

  it('keeps system message detail inside the business panel', () => {
    const id = '7a4fb8f6-4767-4eda-af66-77b0aeeb9371';
    expect(parseOperatorRoute(['mesajlar', id])).toEqual({
      section: 'messages',
      extra: [id],
    });
    expect(operatorSystemMessagePath('tr', 'business', id)).toBe(`/isletme-paneli/mesajlar/${id}`);
    expect(operatorPathForMemberRoute('tr', 'business', `/mesajlar/${id}`)).toBe(
      `/isletme-paneli/mesajlar/${id}`,
    );
    expect(operatorPathForMemberRoute('en', 'institution', `/en/messages/${id}`)).toBe(
      `/en/institution-panel/messages/${id}`,
    );
  });

  it('keeps settings subsections inside the panel instead of member home', () => {
    expect(parseOperatorRoute(['ayarlar', 'guvenlik'])).toEqual({
      section: 'settings',
      extra: ['guvenlik'],
    });
    expect(parseOperatorSettingsSection('tr', [])).toBe('general');
    expect(parseOperatorSettingsSection('tr', ['bildirimler'])).toBe('notifications');
    expect(parseOperatorSettingsSection('tr', ['not-a-setting'])).toBeNull();
    expect(operatorSettingsPath('tr', 'business', 'security')).toBe(
      '/isletme-paneli/ayarlar/guvenlik',
    );
    expect(operatorSettingsPath('en', 'business', 'general')).toBe(
      '/en/business-panel/settings/general',
    );
    expect(operatorPathForMemberRoute('tr', 'business', '/ayarlar/guvenlik')).toBe(
      '/isletme-paneli/ayarlar/guvenlik',
    );
    expect(operatorPathForMemberRoute('tr', 'business', '/ayarlar/konum')).toBe(
      '/isletme-paneli/ayarlar/genel',
    );
    expect(operatorPathForMemberRoute('tr', 'business', '/profil/duzenle')).toBe(
      '/isletme-paneli/ayarlar/hesap',
    );
    expect(operatorPathForMemberRoute('tr', 'business', '/arkadaslar')).toBeNull();
  });
});
