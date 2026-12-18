import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { PremiumPage } from '../../src/premium-pages';
import { ThemeProvider } from '../../src/ui';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
}));
jest.mock('../../src/store-purchase', () => ({ StorePurchase: () => null }));
let mockOffer = true;
jest.mock('../../src/app-context', () => ({
  ...jest.requireActual('../../src/app-context'),
  useApp: () => ({ user: { premium: { premiumAdFree: mockOffer } } }),
}));
jest.mock('../../src/reference-api/premium', () => ({
  fetchPremiumHistory: async () => [
    {
      eventType: 'extended',
      subscriptionPublicId: 'x',
      createdAt: '2026-03-12T12:00:00Z',
      planCode: 'monthly',
      startsAt: '2026-03-12T12:00:00Z',
      expiresAt: '2026-04-11T12:00:00Z',
      source: 'google_play',
    },
    { eventType: 'admin_revoked', subscriptionPublicId: 'y', createdAt: '2026-02-20T12:00:00Z' },
  ],
  fetchPremiumPlans: async () => [],
  fetchPremiumStatus: async () => ({
    isPremium: false,
    adFree: false,
    premiumBadgeEnabled: mockOffer,
    premiumAdFree: mockOffer,
    premiumShowcaseEnabled: mockOffer,
    premiumDailyStoryLimit: mockOffer ? 9 : 6,
    standardDailyStoryLimit: 3,
  }),
}));

test('standard viewers see the current offer and lose disabled benefits on refresh', async () => {
  const page = () => (
    <ThemeProvider>
      <PremiumPage />
    </ThemeProvider>
  );
  const view = await render(page());
  expect(await screen.findByText(/Günlük hikâye limiti: 9 .* 3/)).toBeOnTheScreen();
  const benefits = ['Reklamsız deneyim', 'Premium üye rozeti', 'Vitrin (ürün/hizmet satışı)'];
  for (const label of benefits) expect(screen.getByText(label)).toBeOnTheScreen();
  mockOffer = false;
  await view.rerender(page());
  expect(await screen.findByText(/Günlük hikâye limiti: 6 .* 3/)).toBeOnTheScreen();
  for (const label of benefits) expect(screen.queryByText(label)).toBeNull();
});

test('Premium history translates purchases and administrative actions in Turkish', async () => {
  await render(
    <ThemeProvider>
      <PremiumPage history />
    </ThemeProvider>,
  );
  expect(await screen.findByText('Premium süresi uzatıldı')).toBeOnTheScreen();
  expect(screen.getByText('Aylık · Google Play')).toBeOnTheScreen();
  expect(screen.getByText('Kayıtlı üyelik dönemi')).toBeOnTheScreen();
  expect(screen.getByText('Yönetici Premium üyeliği sonlandırdı')).toBeOnTheScreen();
  expect(screen.queryByText(/admin_revoked|extended/)).toBeNull();
});
