import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { NativeGroupChatPage } from '../../src/message-pages';
import { SelectField } from '../../src/forms';
import { AppContext, type AppContextValue } from '../../src/app-context';
import { ThemeProvider } from '../../src/ui';
import { api } from '../../src/runtime';
import { publishLiveEvent, resourceMatches } from '../../src/live-updates';
jest.mock('../../src/runtime', () => ({ api: jest.fn(), API_ORIGIN: 'https://sosyospark.com' }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
}));
jest.mock('../../src/remote-media', () => ({ Avatar: () => null, RemoteImage: () => null }));
jest.mock('../../src/live-thread', () => ({
  LiveThread: ({ composer }: { composer: (f: () => Promise<void>) => React.ReactNode }) =>
    composer(async () => {}),
}));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  SafeAreaProvider: ({ children }: React.PropsWithChildren) => children,
  useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }),
}));
const navigate = jest.fn();
const info = {
  groupName: 'Grup',
  viewerCanModerate: false,
  viewerCanCreateChannel: false,
  channels: [
    { slug: 'genel', name: 'Genel', status: 'active', unreadCount: 0 },
    { slug: 'duyuru', name: 'Duyuru', status: 'active', unreadCount: 2 },
  ],
  members: [{ username: 'deniz', displayName: 'Deniz', role: 'member', present: true }],
};
const wrap = (child: React.ReactNode) => (
  <ThemeProvider>
    <AppContext.Provider
      value={{ user: { id: 'viewer' }, navigate, revision: 0 } as unknown as AppContextValue}
    >
      {child}
    </AppContext.Provider>
  </ThemeProvider>
);
beforeEach(() => {
  navigate.mockReset();
  jest.mocked(api).mockReset().mockResolvedValue(info);
});
test('chat channels switch routes and members open their own profiles', async () => {
  await render(wrap(<NativeGroupChatPage group="grup" channel="genel" />));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Kanallar' })).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Kanallar' }));
  await fireEvent.press(screen.getByRole('button', { name: '#duyuru · 2' }));
  expect(navigate).toHaveBeenLastCalledWith({
    name: 'groupChat',
    group: 'grup',
    channel: 'duyuru',
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Üyeler · 1' }));
  await fireEvent.press(screen.getByRole('button', { name: /Deniz · @deniz/ }));
  expect(navigate).toHaveBeenLastCalledWith({ name: 'profile', username: 'deniz' });
});
test('background message invalidation keeps the typed chat draft', async () => {
  await render(wrap(<NativeGroupChatPage group="grup" channel="genel" />));
  await waitFor(() => expect(screen.getByLabelText('Mesajın')).toBeOnTheScreen());
  await fireEvent.changeText(screen.getByLabelText('Mesajın'), 'Gönderilmemiş taslak');
  await act(async () => {
    publishLiveEvent({ type: 'message.created' });
    await new Promise((resolve) => setTimeout(resolve, 180));
  });
  expect(screen.getByDisplayValue('Gönderilmemiş taslak')).toBeOnTheScreen();
  expect(resourceMatches('feed/false', { type: 'notification.created' })).toBe(false);
  expect(resourceMatches('feed/false', { type: 'presence.updated' })).toBe(false);
  expect(resourceMatches('stories', { type: 'stories.invalidated' })).toBe(true);
  expect(resourceMatches('feed/false', { type: 'stories.invalidated' })).toBe(false);
});
test('select placeholders are labels rather than duplicate selectable choices', async () => {
  await render(
    wrap(
      <SelectField
        label="Kategori"
        value=""
        options={[
          { id: 'a', name: 'Spor' },
          { id: 'b', name: 'Kültür' },
        ]}
        onChange={jest.fn()}
      />,
    ),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Kategori: Seç' }));
  expect(screen.getAllByRole('radio')).toHaveLength(2);
  expect(screen.queryByRole('radio', { name: 'Seç' })).toBeNull();
});
