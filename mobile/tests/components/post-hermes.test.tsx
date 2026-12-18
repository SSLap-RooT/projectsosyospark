import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { Post } from '@sosyospark/contracts';
import { AppState, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NativeFeed, NativePostCard } from '../../src/post-pages';
import { LiveThread } from '../../src/live-thread';
import { api } from '../../src/runtime';
import * as saved from '../../src/reference-api/saved';
import { publishLiveEvent } from '../../src/live-updates';
import { AppContext, type AppContextValue } from '../../src/app-context';
import { ThemeProvider } from '../../src/ui';

jest.mock('../../src/runtime', () => ({ api: jest.fn(), API_ORIGIN: 'https://sosyospark.com' }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
}));
jest.mock('../../src/media', () => ({
  NativeVideo: () => null,
  chooseMedia: jest.fn(),
  uploadMedia: jest.fn(),
}));
jest.mock('../../src/weekly-questions', () => ({ NativeWeeklyStrip: () => null }));
jest.mock('../../src/stories', () => ({ StoryStrip: () => null }));
jest.mock('../../src/safety-pages', () => ({ ReportForm: () => null }));
jest.mock('../../src/reference-api/saved', () => ({
  fetchSavedStatus: jest.fn(async () => ({ saved: false })),
  saveItem: jest.fn(async () => {}),
  unsaveItem: jest.fn(async () => {}),
}));
jest.mock('../../src/remote-media', () => ({
  Avatar: () => null,
  RemoteImage: ({ uri, resizeMode }: { uri?: string; resizeMode?: string }) => {
    const React = require('react');
    const { Text } = require('react-native');
    return React.createElement(
      Text,
      { testID: resizeMode === 'contain' ? 'post-fullscreen-image' : 'post-image' },
      uri,
    );
  },
}));

const post: Post = {
  publicId: 'post',
  author: {
    userId: 'author',
    username: 'author',
    displayName: 'Author',
    avatarKey: null,
    avatarUrl: null,
  },
  organization: null,
  scope: 'district',
  visibility: 'same_city',
  status: 'published',
  kind: 'standard',
  provinceId: 'province',
  districtId: 'district',
  provinceSlug: 'province',
  districtSlug: 'district',
  body: 'First feed post',
  publishedAt: '2026-12-12T10:00:00Z',
  editedAt: null,
  media: [],
  likeCount: 0,
  commentCount: 0,
  likedByViewer: false,
  viewerCanDelete: false,
  originalPost: null,
  poll: null,
  mentions: [],
  friendTags: [],
  businessTags: [],
  event: null,
  showInFeed: true,
  boosted: false,
};
const navigate = jest.fn();
const provider = (value: Post, refresh = jest.fn()) => (
  <SafeAreaProvider
    initialMetrics={{
      frame: { x: 0, y: 0, width: 412, height: 915 },
      insets: { top: 24, bottom: 48, left: 0, right: 0 },
    }}
  >
    <ThemeProvider>
      <AppContext.Provider
        value={
          {
            user: { id: 'viewer', accountKind: 'member' },
            revision: 0,
            navigate,
          } as unknown as AppContextValue
        }
      >
        <NativePostCard post={value} refresh={refresh} />
      </AppContext.Provider>
    </ThemeProvider>
  </SafeAreaProvider>
);

const original = Object.getOwnPropertyDescriptor(Array.prototype, 'toSorted');
beforeAll(() =>
  Object.defineProperty(Array.prototype, 'toSorted', {
    configurable: true,
    writable: true,
    value: undefined,
  }),
);
afterAll(() => {
  if (original) Object.defineProperty(Array.prototype, 'toSorted', original);
  else Reflect.deleteProperty(Array.prototype, 'toSorted');
});

test('the feed header keeps neighborhood navigation without loading a daily plan', async () => {
  jest.mocked(api).mockClear().mockResolvedValueOnce({ posts: [], nextCursor: null });
  const user = {
    id: 'viewer',
    accountKind: 'member',
    premium: { adFree: true, dailyStoryLimit: 2 },
  };
  await render(
    <ThemeProvider>
      <AppContext.Provider value={{ user, navigate, revision: 0 } as unknown as AppContextValue}>
        <NativeFeed />
      </AppContext.Provider>
    </ThemeProvider>,
  );
  await waitFor(() => expect(screen.getByText('Mahallem')).toBeOnTheScreen());
  expect(jest.mocked(api).mock.calls.map(([path]) => path)).toContain('/api/v1/feed?limit=20');
  expect(jest.mocked(api).mock.calls.some(([path]) => path.includes('when=plan'))).toBe(false);
});

test('the first feed post renders on a runtime without Array.toSorted', async () => {
  await render(provider(post));
  await waitFor(() => expect(screen.getByText('First feed post')).toBeOnTheScreen());
  expect(screen.getByRole('button', { name: 'Beğen' })).toBeOnTheScreen();
});
test('community news keeps the image above a bold title and separate body', async () => {
  await render(
    provider({
      ...post,
      body: 'Market\n\nSunday',
      news: { publicId: 'news', provinceName: 'Amasya', isReporter: false },
      media: [
        {
          id: 'photo',
          mediaType: 'image',
          mimeType: 'image/jpeg',
          position: 0,
          sizeBytes: 500,
          width: 100,
          height: 100,
          url: 'https://sosyospark.com/market.jpg',
        },
      ],
    }),
  );
  expect(screen.getByText('Market')).toHaveStyle({ fontWeight: '700' });
  const items = screen.getAllByText(/market.jpg|Market|Sunday/);
  expect(items[0]).toBe(screen.getByTestId('post-image'));
  expect(items[1]).toBe(screen.getByText('Market'));
  expect(items[2]).toBe(screen.getByText('Sunday'));
});
test('media order and full-screen selection work without changing the API array', async () => {
  const media = [2, 0, 1].map((position) => ({
    id: String(position),
    mediaType: 'image' as const,
    mimeType: 'image/jpeg',
    width: 100,
    height: 100,
    sizeBytes: 100,
    position,
    url: `https://sosyospark.com/${position}.jpg`,
  }));
  const value = { ...post, media };
  await render(provider(value));
  await waitFor(() => expect(screen.getAllByTestId('post-image')).toHaveLength(3));
  expect(screen.getAllByTestId('post-image').map((node) => node.props.children)).toEqual(
    [0, 1, 2].map((i) => `https://sosyospark.com/${i}.jpg`),
  );
  expect(media.map((item) => item.position)).toEqual([2, 0, 1]);
  await fireEvent.press(screen.getAllByRole('button', { name: 'Fotoğrafı tam ekran aç' })[0]!);
  expect(screen.getByTestId('post-fullscreen-image').props.children).toBe(
    'https://sosyospark.com/0.jpg',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Sonraki' }));
  expect(screen.getByTestId('post-fullscreen-image').props.children).toBe(
    'https://sosyospark.com/1.jpg',
  );
});

test('messages mark the newest receipt read without Array.toSorted or mutating the response', async () => {
  const state = Object.getOwnPropertyDescriptor(AppState, 'currentState');
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    writable: true,
    value: 'active',
  });
  const messages = [
    { publicId: 'older', createdAt: '2026-12-12T10:00:00Z', body: 'Older message' },
    { publicId: 'newer', createdAt: '2026-12-12T10:01:00Z', body: 'Newer message' },
  ];
  const read = jest.fn(async () => {});
  jest.mocked(api).mockResolvedValue({ messages, nextCursor: null });
  try {
    await render(
      <ThemeProvider>
        <AppContext.Provider value={{ revision: 0 } as AppContextValue}>
          <LiveThread<(typeof messages)[number]>
            path="/api/v1/conversations/test"
            parse={(value) => value as { messages: typeof messages; nextCursor: string | null }}
            read={read}
            render={(message) => <Text>{message.body}</Text>}
            composer={() => null}
          />
        </AppContext.Provider>
      </ThemeProvider>,
    );
    await waitFor(() => expect(read).toHaveBeenCalledWith(messages[1]));
    expect(screen.getByText('Older message')).toBeOnTheScreen();
    expect(screen.getByText('Newer message')).toBeOnTheScreen();
    expect(messages.map((message) => message.publicId)).toEqual(['older', 'newer']);
  } finally {
    if (state) Object.defineProperty(AppState, 'currentState', state);
  }
});

test('liking updates only the card immediately, keeps comments mounted and never reloads the feed', async () => {
  const refresh = jest.fn();
  let done: (value: unknown) => void = () => {};
  jest.mocked(api).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        done = resolve;
      }),
  );
  await render(provider(post, refresh));
  await fireEvent.press(screen.getByRole('button', { name: 'Beğen' }));
  expect(screen.getByRole('button', { name: 'Beğenenler · 1' })).toBeOnTheScreen();
  expect(refresh).not.toHaveBeenCalled();
  await act(async () => done({ post: { ...post, likedByViewer: true, likeCount: 1 } }));
  expect(screen.getByRole('button', { name: 'Beğenmekten vazgeç' })).toBeOnTheScreen();
  expect(refresh).not.toHaveBeenCalled();
});
test('a failed like rolls back its local count', async () => {
  jest.spyOn(require('react-native').Alert, 'alert').mockImplementation(() => {});
  jest.mocked(api).mockRejectedValueOnce(new Error('offline'));
  await render(provider(post));
  await fireEvent.press(screen.getByRole('button', { name: 'Beğen' }));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Beğenenler · 0' })).toBeOnTheScreen(),
  );
  jest.restoreAllMocks();
});
test('saving changes the icon in place without a page reload', async () => {
  const refresh = jest.fn();
  await render(provider(post, refresh));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Kaydet' })).toBeEnabled());
  await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Kaydedilenlerden kaldır' })).toBeOnTheScreen(),
  );
  expect(saved.saveItem).toHaveBeenCalledWith('post', post.publicId);
  expect(refresh).not.toHaveBeenCalled();
});

test('another viewer can open the like directory and select a person', async () => {
  jest
    .mocked(api)
    .mockReset()
    .mockResolvedValueOnce({
      users: [{ username: 'deniz', displayName: 'Deniz', avatarUrl: null }],
      nextCursor: null,
    });
  await render(provider({ ...post, likeCount: 1 }));
  await fireEvent.press(screen.getByRole('button', { name: 'Beğenenler · 1' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Deniz' })).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Deniz' }));
  expect(navigate).toHaveBeenLastCalledWith({ name: 'profile', username: 'deniz' });
});

test('a stale background count response cannot overwrite an optimistic like', async () => {
  let oldRead: (value: unknown) => void = () => {},
    likeDone: (value: unknown) => void = () => {};
  jest
    .mocked(api)
    .mockReset()
    .mockImplementation(
      (_path, request) =>
        new Promise((resolve) => {
          if (request?.method === 'POST') likeDone = resolve;
          else oldRead = resolve;
        }),
    );
  await render(provider(post));
  await act(async () => {
    publishLiveEvent({ type: 'post.counts_invalidated', postPublicId: post.publicId });
    await new Promise((resolve) => setTimeout(resolve, 180));
  });
  expect(api).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Beğen' }));
  await act(async () => oldRead({ post }));
  expect(screen.getByRole('button', { name: 'Beğenenler · 1' })).toBeOnTheScreen();
  await act(async () => likeDone({ post: { ...post, likedByViewer: true, likeCount: 1 } }));
  expect(screen.getByRole('button', { name: 'Beğenmekten vazgeç' })).toBeOnTheScreen();
});
test('a submitted comment and its count appear from the mutation response without reloading the feed', async () => {
  const refresh = jest.fn();
  const comment = {
    publicId: 'comment',
    author: post.author,
    body: 'Yeni yorum',
    createdAt: '2026-12-12T10:00:00Z',
    updatedAt: '2026-12-12T10:00:00Z',
    status: 'published',
    editedAt: null,
    viewerCanDelete: true,
    viewerCanEdit: true,
  };
  jest
    .mocked(api)
    .mockReset()
    .mockImplementation(async (_path, request) =>
      request?.method === 'POST'
        ? { comment, post: { ...post, commentCount: 1 } }
        : { comments: [], nextCursor: null },
    );
  await render(provider(post, refresh));
  await fireEvent.press(screen.getByRole('button', { name: 'Yorumlar' }));
  await waitFor(() => expect(screen.getByText('Henüz yorum yok.')).toBeOnTheScreen());
  await fireEvent.changeText(screen.getByLabelText('Yorumun'), 'Yeni yorum');
  await fireEvent.press(screen.getByRole('button', { name: 'Gönder' }));
  await waitFor(() => expect(screen.getByText('Yeni yorum')).toBeOnTheScreen());
  expect(refresh).not.toHaveBeenCalled();
  expect(jest.mocked(api).mock.calls.filter(([, request]) => !request?.method)).toHaveLength(1);
});
