import React from 'react';
import { Alert, AppState } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { NeighborhoodPostCard } from '../../src/community-pages';
import { ProfileBadgeStrip, ProfileGroupList } from '../../src/profile-sections';
import { NewsArticle } from '../../src/library';
import { AppContext, type AppContextValue } from '../../src/app-context';
import { ThemeProvider } from '../../src/ui';
import { api } from '../../src/runtime';
import type { NeighborhoodPost, UserBadge } from '@sosyospark/contracts';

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
jest.mock('../../src/stories', () => ({ StoryViewer: () => null, StoryStrip: () => null }));
const provider = (child: React.ReactNode) => (
  <ThemeProvider>
    <AppContext.Provider
      value={
        {
          navigate: jest.fn(),
          revision: 0,
          user: { id: 'viewer', accountKind: 'member' },
        } as unknown as AppContextValue
      }
    >
      {child}
    </AppContext.Provider>
  </ThemeProvider>
);
const post: NeighborhoodPost = {
  id: 'p',
  category: 'petition',
  title: 'Fiber talebi',
  body: 'Mahallemize fiber istiyoruz.',
  details: {},
  name: 'Üye',
  username: 'uye',
  created: '2026-12-08 08:28:06.912994+00',
  replies: 0,
  counts: [3, 0, 0, 0],
  choice: null,
};
beforeEach(() => {
  jest.mocked(api).mockReset();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());
test('support immediately becomes blue and selected; cancellation reverses the count', async () => {
  let release: (v: unknown) => void = () => {};
  jest
    .mocked(api)
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    )
    .mockResolvedValueOnce({ ok: true });
  const refresh = jest.fn();
  await render(
    provider(<NeighborhoodPostCard post={post} label="Ortak dilekçe" refresh={refresh} />),
  );
  expect(screen.queryByText(/Invalid Date/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Destekliyorum · 3' }));
  expect(screen.getByRole('button', { name: 'Destekledin · 4' })).toHaveStyle({
    backgroundColor: '#50B5FF',
  });
  await act(async () => release({ ok: true }));
  expect(refresh).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Destekledin · 4' }));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Destekliyorum · 3' })).toBeOnTheScreen(),
  );
  expect(jest.mocked(api).mock.calls[1][1]).toEqual({ method: 'POST', body: { choice: null } });
});
test('a rejected support action restores its label and count', async () => {
  jest.mocked(api).mockRejectedValueOnce(new Error('offline'));
  await render(
    provider(<NeighborhoodPostCard post={post} label="Ortak dilekçe" refresh={jest.fn()} />),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Destekliyorum · 3' }));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Destekliyorum · 3' })).toBeOnTheScreen(),
  );
  expect(screen.queryByText('Destekledin · 4')).toBeNull();
});
test('profile badges keep descriptions out of the header and reveal them on tap', async () => {
  const badge = {
    slug: 'event',
    category: 'event',
    name: { tr: 'Katılımcı', en: 'Participant', de: 'Teilnehmer' },
    description: { tr: 'Bir etkinliğe katıldın.', en: 'Joined an event', de: 'Veranstaltung' },
    earnedAt: '2026-12-08T08:28:06.912Z',
    iconUrl: null,
  } as UserBadge;
  await render(provider(<ProfileBadgeStrip badges={[badge]} />));
  expect(screen.queryByText('Katılımcı')).toBeNull();
  expect(screen.queryByText('Bir etkinliğe katıldın.')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Katılımcı' }));
  expect(screen.getByText('Bir etkinliğe katıldın.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Rozet bilgisini kapat' }));
  expect(screen.queryByText('Bir etkinliğe katıldın.')).toBeNull();
});
test('the complete group row opens the selected group', async () => {
  const open = jest.fn();
  await render(
    provider(
      <ProfileGroupList
        groups={[{ slug: 'sahil', name: 'Sahil Grubu', memberCount: 24 }]}
        onOpen={open}
      />,
    ),
  );
  await fireEvent.press(screen.getByRole('button', { name: /Sahil Grubu/ }));
  expect(open).toHaveBeenCalledWith('sahil');
  expect(screen.queryByText('Grubu aç')).toBeNull();
});
test('reading a news article never offers an external source button', async () => {
  const state = Object.getOwnPropertyDescriptor(AppState, 'currentState');
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
  jest.mocked(api).mockResolvedValueOnce({
    slug: 'yerel-haber',
    title: 'Yerel Haber',
    sourceName: 'SosyoSpark',
    sourceUrl: 'https://example.com/article',
    publishedAt: '2026-12-08T08:28:06.912Z',
    summary: 'Özet',
    body: 'Haberin metni',
    imageUrl: null,
    media: [],
  });
  try {
    await render(provider(<NewsArticle slug="yerel-haber" />));
    await waitFor(() => expect(screen.getByText('Haberin metni')).toBeOnTheScreen());
    expect(screen.queryByRole('button', { name: /Kaynağa/i })).toBeNull();
  } finally {
    if (state) Object.defineProperty(AppState, 'currentState', state);
  }
});
