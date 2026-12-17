import { Alert } from 'react-native';
import * as Location from 'expo-location';
import { requestForegroundUse, trackingNotice } from '../../src/location-disclosure';

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  requestBackgroundPermissionsAsync: jest.fn(),
}));
afterEach(() => jest.restoreAllMocks());

it.each(['discovery', 'compass', 'login'] as const)(
  'lets users cancel %s before any system prompt',
  async (purpose) => {
    jest
      .mocked(Location.getForegroundPermissionsAsync)
      .mockResolvedValue({ granted: false, canAskAgain: true } as never);
    jest.spyOn(Alert, 'alert').mockImplementation((title, body, actions) => {
      expect(title).toBe('Konum bilgilerinin kullanımı');
      expect(body).toContain('Arkadaş paylaşımı');
      expect(body).toContain('Anonim işletme sayımı');
      expect(body).toContain('arka plandayken');
      actions?.find((b) => b.style === 'cancel')?.onPress?.();
    });
    expect(await requestForegroundUse(purpose)).toBe('cancelled');
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    expect(Location.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
  },
);

it('asks before sending a discovery fix even with foreground access', async () => {
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ granted: true } as never);
  jest.spyOn(Alert, 'alert').mockImplementation((_title, body, _actions, options) => {
    expect(body).toContain('bir kez alıp sunucusuna gönderir');
    options?.onDismiss?.();
  });
  expect(await requestForegroundUse('discovery')).toBe('cancelled');
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
});

it.each([true, false])(
  'describes both uses and distinguishes the selected modes when background=%s',
  (background) => {
    for (const share of ['hour', 'off'] as const)
      for (const count of [true, false]) {
        const copy = trackingNotice(
          {
            share,
            count,
            background,
            available: null,
            showFriends: true,
            consent: true,
            excluded: [],
          },
          false,
        );
        expect(copy).toContain('yaklaşık konumun');
        expect(copy).toContain('hassas konumun');
        expect(copy).toContain('arka plandayken');
        expect(copy).toContain('Arkadaş paylaşımı · ' + (share === 'off' ? 'Kapalı' : '1 saat'));
        expect(copy).toContain('Anonim işletme sayımı · ' + (count ? 'Açık' : 'Kapalı'));
        expect(copy).toContain(
          'Arka planda konum · ' + (background && (count || share !== 'off') ? 'Açık' : 'Kapalı'),
        );
      }
  },
);
