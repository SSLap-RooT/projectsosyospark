import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { NativeNewsComposer } from '../../src/news-composer';
import { AppContext, type AppContextValue } from '../../src/app-context';
import { ThemeProvider } from '../../src/ui';
import { api } from '../../src/runtime';
import { chooseMedia, uploadMedia } from '../../src/media';

jest.mock('../../src/runtime', () => ({ api: jest.fn(), API_ORIGIN: 'https://sosyospark.com' }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
}));
jest.mock('../../src/remote-media', () => ({ RemoteImage: () => null }));
jest.mock('../../src/media', () => ({
  chooseMedia: jest.fn(),
  uploadMedia: jest.fn(),
  NativeVideo: () => null,
}));
jest.mock('expo-video', () => ({ useVideoPlayer: jest.fn(), VideoView: () => null }));
const onPublished = jest.fn();
const wrap = () => (
  <ThemeProvider>
    <AppContext.Provider
      value={{ navigate: jest.fn(), setComposeBusy: jest.fn() } as unknown as AppContextValue}
    >
      <NativeNewsComposer onPublished={onPublished} />
    </AppContext.Provider>
  </ThemeProvider>
);
const mediaToken = '00000000-0000-4000-8000-000000000001';
let reporter = false;
beforeEach(() => {
  jest.mocked(api).mockReset();
  onPublished.mockClear();
  reporter = false;
  jest.mocked(chooseMedia).mockResolvedValue({
    uri: 'file:///picked.jpg',
    width: 200,
    height: 100,
    type: 'image',
    mimeType: 'image/jpeg',
  });
  jest.mocked(uploadMedia).mockResolvedValue({
    mediaToken,
    media: {
      mediaType: 'image',
      mimeType: 'image/jpeg',
      width: 200,
      height: 100,
      sizeBytes: 100,
    },
  });
  jest.mocked(api).mockImplementation(async (path, request) => {
    if (path === '/api/v1/news/eligibility')
      return {
        provinceId: mediaToken,
        provinceName: 'Antalya',
        submissionsToday: 0,
        dailyLimit: 2,
        approvedCount: 1,
        reporterThreshold: 10,
        reporterStatus: reporter ? 'active' : 'none',
      };
    if (path === '/api/v1/news/mine') return { items: [], nextCursor: null };
    if (path === '/api/v1/news' && request?.method === 'POST')
      return {
        publicId: mediaToken,
        postPublicId: reporter ? mediaToken : null,
        status: reporter ? 'approved' : 'pending',
      };
    throw new Error('Unexpected endpoint');
  });
});
async function fillReport() {
  await waitFor(() => expect(screen.getByLabelText('Haber başlığı')).toBeOnTheScreen());
  await fireEvent.changeText(screen.getByLabelText('Haber başlığı'), 'Mahallede yeni kütüphane');
  await fireEvent.changeText(screen.getByLabelText('Haber metni'), 'Bugün kapılarını açtı.');
  await fireEvent.press(
    screen.getByRole('button', { name: 'Galeriden fotoğraf / sesli video seç' }),
  );
  await waitFor(() => expect(screen.getByRole('button', { name: 'Kaldır' })).toBeOnTheScreen());
  await fireEvent.press(
    screen.getByRole('checkbox', {
      name: 'Görselleri veya videoyu kendi telefonumla çektim; paylaşım hakkı bana ait.',
    }),
  );
}
test('news submission requires original-media consent and sends the same archive/category payload as web', async () => {
  await render(wrap());
  await waitFor(() => expect(screen.getByLabelText('Haber başlığı')).toBeOnTheScreen());
  expect(
    screen.getByRole('button', { name: 'Herkese açık haber olarak onaya gönder' }),
  ).toBeDisabled();
  await fillReport();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Herkese açık haber olarak onaya gönder' }),
  );
  await waitFor(() => expect(screen.getByText('Haberin kaydedildi.')).toBeOnTheScreen());
  const submit = jest
    .mocked(api)
    .mock.calls.find(([path, request]) => path === '/api/v1/news' && request?.method === 'POST')!;
  expect(submit[1]!.body).toEqual({
    title: 'Mahallede yeni kütüphane',
    body: 'Bugün kapılarını açtı.',
    mediaTokens: [mediaToken],
    originalMediaConfirmed: true,
    publicArchive: true,
    category: 'news',
  });
  expect(onPublished).not.toHaveBeenCalled();
});
test('a verified reporter publication closes the sheet only after a published post is returned', async () => {
  reporter = true;
  await render(wrap());
  await fillReport();
  await fireEvent.press(screen.getByRole('button', { name: 'Herkese açık yayımla' }));
  await waitFor(() => expect(onPublished).toHaveBeenCalledTimes(1));
});
