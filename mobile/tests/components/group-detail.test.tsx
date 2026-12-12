import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import type { Group } from '@sosyospark/contracts';
import { NativeGroupPage, GroupComposer } from '../../src/group-detail';
import { AppContext, type AppContextValue } from '../../src/app-context';
import { ThemeProvider } from '../../src/ui';
import { api } from '../../src/runtime';
import * as groups from '../../src/reference-api/groups';
import { chooseMedia, uploadMedia } from '../../src/media';

jest.mock('../../src/runtime', () => ({ api: jest.fn(), API_ORIGIN: 'https://sosyospark.com' }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
}));
jest.mock('../../src/remote-media', () => ({ Avatar: () => null, RemoteImage: () => null }));
jest.mock('../../src/reference-api/groups', () => ({
  fetchGroup: jest.fn(),
  fetchGroupPosts: jest.fn(),
  fetchGroupMembers: jest.fn(),
  fetchGroupManagedEvents: jest.fn(),
  joinGroup: jest.fn(),
  leaveGroup: jest.fn(),
  submitGroup: jest.fn(),
}));
jest.mock('../../src/media', () => ({
  NativeVideo: () => null,
  chooseMedia: jest.fn(),
  uploadMedia: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  SafeAreaProvider: ({ children }: React.PropsWithChildren) => children,
  useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }),
}));
const id = '00000000-0000-4000-8000-000000000001';
const group = {
  publicId: id,
  slug: 'sahil',
  name: 'Sahil Grubu',
  description: 'Sahilde birlikte etkinlik yapıyoruz.',
  scope: 'province',
  status: 'active',
  category: { slug: 'sports', nameKey: 'Spor' },
  memberCount: 23,
  postCount: 2,
  friendsInGroupCount: 1,
  spokespersons: [],
  avatarUrl: null,
  coverUrl: null,
  viewerMembership: { status: 'active', role: 'member' },
  viewerCanManage: false,
  viewerCanSubmit: false,
} as unknown as Group;
const navigate = jest.fn();
const wrap = (child: React.ReactNode) => (
  <ThemeProvider>
    <AppContext.Provider
      value={
        {
          navigate,
          revision: 0,
          user: {
            id: 'viewer',
            accountKind: 'member',
            premium: { postMediaLimit: 2 },
            profile: { displayName: 'Üye', avatarUrl: null },
          },
        } as unknown as AppContextValue
      }
    >
      {child}
    </AppContext.Provider>
  </ThemeProvider>
);
const page = () =>
  wrap(<NativeGroupPage slug="sahil" renderPost={(post) => <Text>{post.body}</Text>} />);
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(api).mockResolvedValue({ ok: true });
  jest.mocked(groups.fetchGroup).mockResolvedValue(group);
  jest.mocked(groups.fetchGroupPosts).mockResolvedValue({ posts: [], nextCursor: null });
  jest.mocked(groups.fetchGroupMembers).mockResolvedValue([
    {
      username: 'deniz',
      displayName: 'Deniz',
      avatarUrl: null,
      role: 'member',
      status: 'active',
      joinedAt: '2026-12-01T10:00:00Z',
      avatarKey: null,
    },
  ]);
  jest.mocked(groups.fetchGroupManagedEvents).mockResolvedValue([
    {
      publicId: id,
      slug: 'yuruyus',
      title: 'Sahil yürüyüşü',
      startsAt: '2026-12-12T10:00:00Z',
      endsAt: '2026-12-12T12:00:00Z',
      status: 'published',
    },
  ]);
});
test('group detail has the mobile-web header, member/event rows, and default chat destination', async () => {
  await render(page());
  await waitFor(() => expect(screen.getByText('Sahil Grubu')).toBeOnTheScreen());
  expect(screen.getByText('23 Üyeler')).toBeOnTheScreen();
  expect(screen.getByLabelText('Grupta paylaş')).toBeOnTheScreen();
  expect(screen.queryByText('Kapsam')).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: 'Hakkında' }));
  expect(screen.getByText(group.description)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('tab', { name: 'Üyeler' }));
  await waitFor(() => expect(screen.getByText('@deniz · Üye')).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Deniz' }));
  expect(navigate).toHaveBeenLastCalledWith({ name: 'profile', username: 'deniz' });
  await fireEvent.press(screen.getByRole('tab', { name: 'Etkinlikler' }));
  await waitFor(() => expect(screen.getByText('Sahil yürüyüşü')).toBeOnTheScreen());
  await fireEvent.press(screen.getByRole('button', { name: 'Sahil yürüyüşü' }));
  expect(navigate).toHaveBeenLastCalledWith({ name: 'event', slug: 'yuruyus' });
  await fireEvent.press(screen.getByRole('button', { name: 'Sohbete gir' }));
  expect(navigate).toHaveBeenLastCalledWith({
    name: 'groupChat',
    group: 'sahil',
    channel: 'genel',
  });
});
test('joining uses the existing action and reveals the member composer after refresh', async () => {
  jest
    .mocked(groups.fetchGroup)
    .mockResolvedValueOnce({ ...group, viewerMembership: null })
    .mockResolvedValue(group);
  await render(page());
  await waitFor(() => expect(screen.getByRole('button', { name: 'Katıl' })).toBeOnTheScreen());
  expect(screen.queryByRole('tab', { name: 'Sohbet' })).toBeNull();
  expect(screen.queryByLabelText('Grupta paylaş')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Katıl' }));
  await waitFor(() => expect(screen.getByLabelText('Grupta paylaş')).toBeOnTheScreen());
  expect(groups.joinGroup).toHaveBeenCalledWith('sahil');
});
test('banned and inactive memberships never expose joining or posting', async () => {
  jest
    .mocked(groups.fetchGroup)
    .mockResolvedValue({ ...group, viewerMembership: { role: 'member', status: 'banned' } });
  await render(page());
  await waitFor(() => expect(screen.getByText('Sahil Grubu')).toBeOnTheScreen());
  expect(screen.queryByRole('button', { name: 'Katıl' })).toBeNull();
  expect(screen.queryByLabelText('Grupta paylaş')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Sohbete gir' })).toBeNull();
});
test('the group menu leaves through the membership API and refreshes the header', async () => {
  await render(page());
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Grup seçenekleri' })).toBeOnTheScreen(),
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Grup seçenekleri' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Ayrıl' }));
  await waitFor(() => expect(groups.leaveGroup).toHaveBeenCalledWith('sahil'));
});
test('the compact composer uploads to the real shared media endpoint and binds group scope', async () => {
  const onSaved = jest.fn();
  jest
    .mocked(chooseMedia)
    .mockResolvedValue({ uri: 'file:///picked.jpg', width: 100, height: 100, type: 'image' });
  jest.mocked(uploadMedia).mockResolvedValue({ mediaToken: id, media: { mediaType: 'image' } });
  await render(wrap(<GroupComposer group={group} onSaved={onSaved} />));
  await fireEvent.changeText(screen.getByLabelText('Grupta paylaş'), ' Birlikte yürüyelim ');
  await fireEvent.press(screen.getByRole('button', { name: 'Görsel ekle' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Kaldır' })).toBeOnTheScreen());
  expect(jest.mocked(uploadMedia).mock.calls[0]![0]).toBe('/api/v1/posts/media');
  await fireEvent.press(screen.getByRole('button', { name: 'Paylaş' }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(api).toHaveBeenCalledWith('/api/v1/groups/sahil/posts', {
    method: 'POST',
    body: { scope: 'province', body: 'Birlikte yürüyelim', mediaTokens: [id] },
  });
  expect(screen.getByLabelText('Grupta paylaş').props.value).toBe('');
});
