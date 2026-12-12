import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { Post } from '@sosyospark/contracts';
import { AppState, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NativePostCard } from '../../src/post-pages';
import { LiveThread } from '../../src/live-thread';
import { api } from '../../src/runtime';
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
jest.mock('../../src/stories', () => ({ StoryStrip: () => null }));
jest.mock('../../src/safety-pages', () => ({ ReportForm: () => null }));
jest.mock('../../src/reference-api/saved', () => ({
  fetchSavedStatus: jest.fn(async () => ({ saved: false })),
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
const provider = (value: Post) => (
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
            navigate: jest.fn(),
          } as unknown as AppContextValue
        }
      >
        <NativePostCard post={value} refresh={jest.fn()} />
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

test('the first feed post renders on a runtime without Array.toSorted', async () => {
  await render(provider(post));
  await waitFor(() => expect(screen.getByText('First feed post')).toBeOnTheScreen());
  expect(screen.getByRole('button', { name: 'Beğen' })).toBeOnTheScreen();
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
