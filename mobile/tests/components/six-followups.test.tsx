import React from 'react';
import { Alert, AppState, Linking, Text } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { Post, SessionUser } from '@sosyospark/contracts';
import { NativePostCard } from '../../src/post-pages';
import { NewsArticle } from '../../src/library';
import { PharmaciesPage } from '../../src/pharmacies';
import { SafeFrame } from '../../src/safe-frame';
import { AppContext, type AppContextValue } from '../../src/app-context';
import { ThemeProvider } from '../../src/ui';
import { api } from '../../src/runtime';

jest.mock('../../src/runtime', () => ({ api: jest.fn(), API_ORIGIN: 'https://sosyospark.com' }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
}));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  SafeAreaProvider: ({ children }: React.PropsWithChildren) => children,
  useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }),
}));
jest.mock('../../src/remote-media', () => ({
  Avatar: () => null,
  RemoteImage: ({ uri }: { uri?: string }) => {
    const React = require('react'),
      { Text } = require('react-native');
    return React.createElement(Text, { testID: 'article-image' }, uri);
  },
}));
jest.mock('../../src/media', () => ({
  NativeVideo: () => null,
  chooseMedia: jest.fn(),
  uploadMedia: jest.fn(),
}));
jest.mock('../../src/stories', () => ({ StoryStrip: () => null, StoryViewer: () => null }));
jest.mock('../../src/reference-api/saved', () => ({
  fetchSavedStatus: jest.fn(async () => ({ saved: false })),
}));
jest.mock('../../src/safety-pages', () => ({
  ReportForm: () => {
    const React = require('react'),
      { Text } = require('react-native');
    return React.createElement(Text, null, 'Şikâyet gerekçesi');
  },
}));

const post = {
  publicId: 'post-id',
  author: { userId: 'other', username: 'uye', displayName: 'Üye', avatarUrl: null },
  body: 'Gönderinin içeriği',
  publishedAt: '2026-12-12T10:00:00Z',
  editedAt: null,
  media: [],
  friendTags: [],
  businessTags: [],
  mentions: [],
  poll: null,
  organization: null,
  originalPost: null,
  kind: 'standard',
  viewerCanDelete: false,
  likeCount: 0,
  commentCount: 0,
} as unknown as Post;
const open = jest.fn();
const wrap = (child: React.ReactNode) => (
  <ThemeProvider>
    <AppContext.Provider
      value={
        {
          user: { id: 'viewer', accountKind: 'member' },
          revision: 0,
          navigate: open,
        } as unknown as AppContextValue
      }
    >
      {child}
    </AppContext.Provider>
  </ThemeProvider>
);
const state = Object.getOwnPropertyDescriptor(AppState, 'currentState');
beforeEach(() => {
  jest.mocked(api).mockReset();
  open.mockClear();
  Object.defineProperty(AppState, 'currentState', { configurable: true, value: 'active' });
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
  jest.restoreAllMocks();
  if (state) Object.defineProperty(AppState, 'currentState', state);
});

test('Android three-button navigation consumes space in the root flex layout', async () => {
  await render(
    <SafeFrame testID="screen">
      <Text>Son içerik</Text>
    </SafeFrame>,
  );
  expect(screen.getByTestId('screen')).toHaveStyle({
    paddingBottom: 48,
    paddingTop: 24,
    flex: 1,
    minHeight: 0,
  });
});
test('the post menu opens above the feed and report opens in the same visible sheet', async () => {
  await render(wrap(<NativePostCard post={post} refresh={jest.fn()} />));
  expect(screen.queryByRole('button', { name: 'Şikâyet et' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Gönderi seçenekleri' }));
  const report = screen.getByRole('button', { name: 'Şikâyet et' });
  expect(report).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Gönderiyi sil' })).toBeNull();
  await fireEvent.press(report);
  expect(screen.getByText('Şikâyet gerekçesi')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Kapat' }));
  expect(screen.queryByText('Şikâyet gerekçesi')).toBeNull();
});
test('own-post deletion requires confirmation and calls the existing delete API', async () => {
  const refresh = jest.fn();
  jest.mocked(api).mockResolvedValue({ ok: true });
  await render(
    wrap(<NativePostCard post={{ ...post, viewerCanDelete: true }} refresh={refresh} />),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Gönderi seçenekleri' }));
  expect(screen.queryByRole('button', { name: 'Şikâyet et' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Gönderiyi sil' }));
  expect(api).not.toHaveBeenCalled();
  const buttons = jest.mocked(Alert.alert).mock.calls.at(-1)![2]!;
  await act(async () => buttons.find((button) => button.text === 'Sil')!.onPress!());
  await waitFor(() => expect(screen.queryByText('Gönderinin içeriği')).toBeNull());
  expect(refresh).not.toHaveBeenCalled();
  expect(api).toHaveBeenCalledWith('/api/v1/posts/post-id', { method: 'DELETE' });
});
test('group posts can disable repost while preserving their options menu', async () => {
  await render(wrap(<NativePostCard post={post} refresh={jest.fn()} allowRepost={false} />));
  expect(screen.queryByRole('button', { name: 'Paylaş' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Gönderi seçenekleri' })).toBeOnTheScreen();
});
test('a news hero appears once and distinct additional images remain visible', async () => {
  jest.mocked(api).mockResolvedValue({
    imageUrl: 'https://sosyospark.com/hero.jpg',
    title: 'Haber',
    sourceName: 'Kaynak',
    publishedAt: '2026-12-12T10:00:00Z',
    summary: 'Özet',
    body: 'Haber metni',
    media: [
      { type: 'image', url: 'https://sosyospark.com/hero.jpg' },
      { type: 'image', url: 'https://sosyospark.com/extra.jpg' },
      { type: 'image', url: 'https://sosyospark.com/extra.jpg' },
    ],
  });
  await render(wrap(<NewsArticle slug="haber" />));
  await waitFor(() => expect(screen.getByText('Haber metni')).toBeOnTheScreen());
  expect(screen.getAllByTestId('article-image').map((image) => image.props.children)).toEqual([
    'https://sosyospark.com/hero.jpg',
    'https://sosyospark.com/extra.jpg',
  ]);
});
test('pharmacy attribution is plain text; call and map actions remain', async () => {
  const fetcher = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    json: async () => ({
      status: 'ok',
      date: '2026-12-12',
      fetchedAt: null,
      truncated: false,
      pharmacies: [
        {
          id: 1,
          name: 'Merkez Eczanesi',
          address: 'Merkez cad.',
          district: 'Merkez',
          phone: '03581234567',
          phoneE164: '+903581234567',
          dutyStart: null,
          dutyEnd: null,
        },
      ],
    }),
  } as Response);
  jest
    .mocked(api)
    .mockImplementation(async (path) =>
      path.endsWith('/districts')
        ? { districts: [] }
        : { provinces: [{ id: 'province', name: 'Amasya', slug: 'amasya' }] },
    );
  await render(
    wrap(<PharmaciesPage user={{ location: { provinceId: 'province' } } as SessionUser} />),
  );
  await waitFor(() => expect(screen.getByText('Merkez Eczanesi')).toBeOnTheScreen());
  expect(screen.getByText('Veri · Eczane Adresi')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Veri · Eczane Adresi' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Resmî nöbet listesi' })).toBeNull();
  const link = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  await fireEvent.press(screen.getByRole('button', { name: '03581234567' }));
  expect(link).toHaveBeenCalledWith('tel:+903581234567');
  expect(screen.getByRole('button', { name: 'Haritada göster' })).toBeOnTheScreen();
  fetcher.mockRestore();
});
