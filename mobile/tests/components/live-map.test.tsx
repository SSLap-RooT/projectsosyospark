import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AppContext, type AppContextValue } from '../../src/app-context';
import { ThemeProvider } from '../../src/ui';
import { LiveMapPage, MapSettingsPage } from '../../src/live-map';
import { api } from '../../src/runtime';
import { permission, updateTracking } from '../../src/map-tracking';
jest.mock('../../src/map-canvas', () => ({ Canvas: () => null }));
jest.mock('../../src/map-tracking', () => ({ permission: jest.fn(), updateTracking: jest.fn() }));
jest.mock('../../src/runtime', () => ({ api: jest.fn() }));
jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(async () => null) }));
const navigate = jest.fn();
const provider = (node: React.ReactNode) => (
  <ThemeProvider>
    <AppContext.Provider
      value={{ navigate, user: { id: 'member' }, revision: 0 } as unknown as AppContextValue}
    >
      {node}
    </AppContext.Provider>
  </ThemeProvider>
);
test('native venue actions preserve public coordinates and never request sharing on browse', async () => {
  const place = {
    name: 'Sahil Kafe',
    district: 'Konak',
    latitude: 38.42,
    longitude: 27.13,
    profile: 'pin',
    slug: 'sahil',
    band: 5,
    hours: [],
    campaigns: [],
    openingHours: null,
    category: 'cafe',
  };
  jest.mocked(api).mockResolvedValue({
    at: Date.now(),
    places: [place],
    friends: [],
    events: [],
    showFriends: true,
  });
  await render(provider(<LiveMapPage />));
  await fireEvent.press(await screen.findByText('Hareketli'));
  await fireEvent.press(screen.getByText('Liste · 1'));
  expect(screen.getByText(/5\+ üye/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Anlık buluşma oluştur'));
  expect(navigate).toHaveBeenCalledWith({
    name: 'eventCreate',
    venue: {
      name: 'Sahil Kafe',
      address: 'Konak',
      url: 'https://www.google.com/maps/search/?api=1&query=38.42,27.13',
    },
  });
  expect(permission).not.toHaveBeenCalled();
  expect(updateTracking).not.toHaveBeenCalled();
});
test('visibility defaults do not grant personal sharing and ghost mode revokes both purposes', async () => {
  const preferences = {
    showFriends: true,
    count: false,
    excluded: [],
    friends: [],
    available: null,
    shareUntil: null,
    background: false,
    revision: null,
  };
  jest.mocked(api).mockResolvedValue(preferences);
  jest.mocked(updateTracking).mockResolvedValue(preferences as never);
  await render(provider(<MapSettingsPage />));
  await fireEvent.press(await screen.findByText(/Hayalet modunu aç/));
  expect(updateTracking).toHaveBeenCalledWith(
    expect.objectContaining({
      count: false,
      share: 'off',
      background: false,
      available: null,
      showFriends: true,
    }),
  );
  expect(permission).not.toHaveBeenCalled();
});
