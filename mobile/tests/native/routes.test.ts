import { routeFromWebUrl } from '../../src/web-navigation';
import * as paths from '../../src/reference-api/paths';

const id = '11111111-1111-4111-8111-111111111111';
test.each(['tr', 'en', 'de'] as const)(
  'native routing follows actual web route builders in %s',
  (locale) => {
    for (const [make, name] of [
      [paths.postPath, 'post'],
      [paths.storyPath, 'story'],
      [paths.ticketPath, 'ticket'],
      [paths.auctionPath, 'auction'],
      [paths.campaignPath, 'campaign'],
      [paths.systemMessagePath, 'systemMessage'],
      [paths.conversationPath, 'conversation'],
    ] as const) {
      expect(routeFromWebUrl(make(locale, id))).toEqual({ name, id });
    }
    expect(routeFromWebUrl(paths.groupManagePath(locale, 'yerel-grup'))).toEqual({
      name: 'groupManage',
      slug: 'yerel-grup',
    });
    expect(routeFromWebUrl(paths.groupChatPath(locale, 'yerel-grup'))).toEqual({
      name: 'groupChat',
      group: 'yerel-grup',
      channel: 'genel',
    });
    expect(routeFromWebUrl(paths.groupChatPath(locale, 'yerel-grup', 'spor'))).toEqual({
      name: 'groupChat',
      group: 'yerel-grup',
      channel: 'spor',
    });
    expect(routeFromWebUrl(paths.eventCheckInPath(locale, 'etkinlik'))).toEqual({
      name: 'eventCheckIn',
      slug: 'etkinlik',
    });
    expect(routeFromWebUrl(paths.eventManagePath(locale, 'etkinlik'))).toEqual({
      name: 'eventManage',
      slug: 'etkinlik',
    });
    expect(routeFromWebUrl(paths.showcaseItemPath(locale, 'test.user', id))).toEqual({
      name: 'showcaseItem',
      id,
    });
    expect(routeFromWebUrl(paths.messagesTabPath(locale, 'system'))).toEqual({
      name: 'systemInbox',
    });
    expect(routeFromWebUrl(paths.organizationAdsPath(locale, id))).toEqual({
      name: 'organizationManage',
      id,
      section: locale === 'tr' ? 'reklamlar' : locale === 'en' ? 'ads' : 'anzeigen',
      extra: [],
    });
  },
);
test('URLs cannot open a foreign host, API, administrator page, or encoded path separator', () => {
  for (const href of [
    'https://evil.example/mesajlar',
    '//evil.example/gonderi/' + id,
    'javascript:alert(1)',
    'http://sosyospark.com/mesajlar',
    '/api/v1/users',
    '/yonetim',
    '/en/admin/users',
    '/kullanici/%2fadmin',
    '/kullanici/%5cadmin',
    '/gonderi/%ZZ',
  ])
    expect(routeFromWebUrl(href)).toBeNull();
});
test('purchase return identifies an existing server intent and never treats a URL as payment success', () => {
  expect(routeFromWebUrl('/satin-al/sonuc?paymentIntent=' + id)).toEqual({
    name: 'purchaseResult',
    id,
  });
  expect(routeFromWebUrl('/satin-al/sonuc?success=true')).toBeNull();
});
