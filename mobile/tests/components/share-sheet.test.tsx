import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { NativeShareSheet } from '../../src/share-sheet';
import { AppContext, type AppContextValue } from '../../src/app-context';
import { ThemeProvider } from '../../src/ui';
import { api } from '../../src/runtime';

jest.mock('../../src/runtime', () => ({ api: jest.fn(), API_ORIGIN: 'https://sosyospark.com' }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
}));
jest.mock('../../src/remote-media', () => ({ Avatar: () => null, RemoteImage: () => null }));
jest.mock('../../src/media', () => ({
  NativeVideo: () => null,
  chooseMedia: jest.fn(),
  uploadMedia: jest.fn(),
}));
jest.mock('../../src/stories', () => ({ StoryStrip: () => null }));
jest.mock('../../src/news-composer', () => ({
  NativeNewsComposer: () => {
    const React = require('react'),
      { Text } = require('react-native');
    return React.createElement(Text, null, 'Haber düzenleyici');
  },
}));
const interestId = '00000000-0000-4000-8000-000000000001',
  eventId = '00000000-0000-4000-8000-000000000002';
const eligibility = {
  canPost: true,
  reason: null,
  interestPostsToday: 1,
  interestPostsDailyLimit: 6,
  interests: [{ publicId: interestId, slug: 'muzik', name: 'Müzik' }],
  events: [
    {
      publicId: eventId,
      slug: 'konser',
      title: 'Konser',
      remainingPosts: 3,
      maxPosts: 3,
      remainingFeedPosts: 2,
      maxFeedPosts: 2,
      postingClosesAt: '2026-12-20T00:00:00Z',
    },
  ],
};
const markDraft = jest.fn();
const navigate = jest.fn(),
  saved = jest.fn(),
  close = jest.fn();
const provider = () => (
  <ThemeProvider>
    <AppContext.Provider
      value={
        {
          user: { id: 'viewer', accountKind: 'member', premium: { postMediaLimit: 4 } },
          navigate,
          setComposeBusy: jest.fn(),
        } as unknown as AppContextValue
      }
    >
      <NativeShareSheet
        markDraft={markDraft}
        protectDraft={(leave) => leave()}
        busy={false}
        onClose={close}
        onSaved={saved}
      />
    </AppContext.Provider>
  </ThemeProvider>
);
beforeEach(() => {
  jest.mocked(api).mockReset();
  saved.mockClear();
  close.mockClear();
  navigate.mockClear();
  jest
    .mocked(api)
    .mockImplementation(async (path) =>
      path === '/api/v1/posts/eligibility' ? eligibility : { post: {} },
    );
});
test('the sheet has the three web choices and an explicit interest step before writing', async () => {
  await render(provider());
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Serbest paylaşım' })).toBeOnTheScreen(),
  );
  expect(screen.getByRole('button', { name: 'Haber paylaşımı' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Etkinlik paylaşımı' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Serbest paylaşım' }));
  expect(screen.getByRole('button', { name: 'Devam et' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('radio', { name: 'Müzik' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Devam et' }));
  expect(screen.queryByLabelText('Kapsam')).toBeNull();
  expect(screen.queryByText('Anket ekle')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Paylaşımın'), 'Komşularımla paylaşım');
  await fireEvent.press(screen.getByRole('button', { name: 'Paylaş' }));
  await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
  const create = jest.mocked(api).mock.calls.find(([path]) => path === '/api/v1/posts')!;
  expect(create[1]!.body).toEqual(
    expect.objectContaining({
      interestPublicId: interestId,
      body: 'Komşularımla paylaşım',
      visibility: 'same_city',
      showInFeed: true,
    }),
  );
  expect(create[1]!.body).not.toHaveProperty('eventPublicId');
});
test('event selection binds the correct event and keeps the feed opt in separate', async () => {
  await render(provider());
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Etkinlik paylaşımı' })).toBeOnTheScreen(),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Etkinlik paylaşımı' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Konser' }));
  await fireEvent.changeText(
    screen.getByLabelText('Paylaşımın'),
    'Uzun bir taslağı yanlışlıkla silmeden önce onay istemeliyiz.',
  );
  expect(markDraft).toHaveBeenLastCalledWith(true);
  await fireEvent.changeText(screen.getByLabelText('Paylaşımın'), 'Konserden bir anı');
  expect(markDraft).toHaveBeenLastCalledWith(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Paylaş' }));
  await waitFor(() => expect(saved).toHaveBeenCalled());
  const create = jest.mocked(api).mock.calls.find(([path]) => path === '/api/v1/posts')!;
  expect(create[1]!.body).toEqual(
    expect.objectContaining({ eventPublicId: eventId, showInFeed: false }),
  );
  expect(create[1]!.body).not.toHaveProperty('interestPublicId');
});
test('news opens its own native editor and closing does not publish anything', async () => {
  await render(provider());
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Haber paylaşımı' })).toBeOnTheScreen(),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Haber paylaşımı' }));
  expect(screen.getByText('Haber düzenleyici')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Kapat' }));
  expect(close).toHaveBeenCalledTimes(1);
  expect(
    jest.mocked(api).mock.calls.every(([, init]) => !init?.method || init.method === 'GET'),
  ).toBe(true);
});
