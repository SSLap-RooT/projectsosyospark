import React from 'react';
import { Animated } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  PassportBook,
  PassportTexture,
  attendancePages,
  latestBadges,
} from '../../src/passport-book';
import { PassportSharePanel } from '../../src/passport-page';
import { ThemeProvider } from '../../src/ui';
import { api } from '../../src/runtime';
import * as Clipboard from 'expo-clipboard';

jest.mock('../../src/runtime', () => ({ api: jest.fn(), API_ORIGIN: 'https://sosyospark.com' }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => {}) }));
jest.mock('../../src/remote-media', () => ({ Avatar: () => null, RemoteImage: () => null }));
const profile = {
  displayName: 'Paylaşılan Üye',
  avatarUrl: null,
  memberSince: '2026-01-01T00:00:00.000Z',
};
const attendance = Array.from({ length: 4 }, (_, index) => ({
  title: `Katılım ${index + 1}`,
  startsAt: '2026-01-02T00:00:00.000Z',
  verifiedAt: '2026-01-02T00:00:00.000Z',
  venueName: null,
  province: null,
  district: null,
}));
beforeEach(() => {
  jest.mocked(api).mockReset();
  jest.spyOn(Animated, 'timing').mockImplementation(() => ({
    start: (done) => done?.({ finished: true }),
    stop: jest.fn(),
    reset: jest.fn(),
  }));
});
afterEach(() => jest.restoreAllMocks());
test('public and owner books have the same cover and independent page navigation', async () => {
  await render(<PassportBook profile={profile} badges={[]} attendance={attendance} />);
  expect(screen.queryByText('Ad Soyad')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'SosyoSpark pasaportunu aç' }));
  expect(screen.getByText('Paylaşılan Üye')).toBeOnTheScreen();
  expect(screen.getByText('Sayfa 1 / 4')).toBeOnTheScreen();
  for (const privateLabel of ['Doğum Tarihi', 'İl / İlçe', 'Kullanıcı Adı'])
    expect(screen.queryByText(privateLabel)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Sonraki →' }));
  expect(screen.getByText('Henüz kazanılmış rozet yok.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Sonraki →' }));
  expect(screen.getByText('Katılım 3')).toBeOnTheScreen();
  expect(screen.queryByText('Katılım 4')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Sonraki →' }));
  expect(screen.getByText('Katılım 4')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Sonraki →' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: '← Önceki' }));
  expect(screen.getByText('Katılım 1')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Pasaportu kapat' }));
  expect(screen.getByRole('button', { name: 'SosyoSpark pasaportunu aç' })).toBeOnTheScreen();
});
test('rapid taps cannot skip pages while a page is turning', async () => {
  const completions: ((event: { finished: boolean }) => void)[] = [];
  jest.mocked(Animated.timing).mockImplementation(() => ({
    start: (done) => {
      if (done) completions.push(done);
    },
    stop: jest.fn(),
    reset: jest.fn(),
  }));
  await render(<PassportBook profile={profile} badges={[]} attendance={attendance} />);
  await fireEvent.press(screen.getByRole('button', { name: 'SosyoSpark pasaportunu aç' }));
  await act(async () => completions.shift()!({ finished: true }));
  await fireEvent.press(screen.getByRole('button', { name: 'Sonraki →' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Sonraki →' }));
  expect(completions).toHaveLength(1);
  await act(async () => completions.shift()!({ finished: true }));
  await act(async () => completions.shift()!({ finished: true }));
  expect(screen.getByText('Sayfa 2 / 4')).toBeOnTheScreen();
});
test('all attendance is paged and badge selection does not mutate the API list', () => {
  expect(attendancePages(attendance).flat()).toEqual(attendance);
  const badges = Array.from({ length: 20 }, (_, index) => ({
    slug: String(index),
    title: String(index),
    earnedAt: new Date(Date.UTC(2026, 0, index + 1)).toISOString(),
    iconUrl: null,
  }));
  expect(latestBadges(badges)).toHaveLength(12);
  expect(latestBadges(badges)[0]!.slug).toBe('19');
  expect(badges[0]!.slug).toBe('0');
});
test('anonymous sharing needs confirmation and generates the existing public web link', async () => {
  const id = '00000000-0000-4000-8000-000000000001';
  jest
    .mocked(api)
    .mockResolvedValueOnce({ enabled: true, shareId: id })
    .mockResolvedValueOnce({ enabled: false, shareId: null });
  await render(
    <ThemeProvider>
      <PassportSharePanel initial={{ enabled: false, shareId: null }} />
    </ThemeProvider>,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Pasaportumu Paylaş' }));
  expect(api).not.toHaveBeenCalled();
  expect(screen.getByText(/Bağlantıya sahip herkes/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Pasaportumu paylaşılabilir yap' }));
  expect(jest.mocked(api).mock.calls[0][1]).toEqual({ method: 'PATCH', body: { enabled: true } });
  await fireEvent.press(screen.getByRole('button', { name: 'Linki Kopyala' }));
  expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
    `https://sosyospark.com/passport/share/${id}?preview=logo-v1`,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Paylaşımı Kapat' }));
  expect(jest.mocked(api).mock.calls[1][1]).toEqual({ method: 'PATCH', body: { enabled: false } });
  expect(screen.queryByRole('button', { name: 'Linki Kopyala' })).toBeNull();
});

test('the same cover stays mounted through opening and closing animations', async () => {
  const completions: ((event: { finished: boolean }) => void)[] = [];
  jest.mocked(Animated.timing).mockImplementation(() => ({
    start: (done) => {
      if (done) completions.push(done);
    },
    stop: jest.fn(),
    reset: jest.fn(),
  }));
  await render(<PassportBook profile={profile} badges={[]} attendance={[]} />);
  const cover = screen.getByTestId('passport-cover-motion');
  await fireEvent.press(screen.getByRole('button', { name: 'SosyoSpark pasaportunu aç' }));
  expect(screen.getByTestId('passport-cover-motion', { includeHiddenElements: true })).toBe(cover);
  expect(Animated.timing).toHaveBeenLastCalledWith(
    expect.anything(),
    expect.objectContaining({ toValue: 1, duration: 850, useNativeDriver: true }),
  );
  await act(async () => completions.shift()!({ finished: true }));
  expect(screen.getByTestId('passport-cover-motion', { includeHiddenElements: true })).toBe(cover);
  expect(cover).toHaveStyle({ opacity: 0 });
  await fireEvent.press(screen.getByRole('button', { name: 'Pasaportu kapat' }));
  expect(cover).toHaveStyle({ opacity: 1 });
  expect(Animated.timing).toHaveBeenLastCalledWith(
    expect.anything(),
    expect.objectContaining({ toValue: 0, duration: 850, useNativeDriver: true }),
  );
  await act(async () => completions.shift()!({ finished: true }));
  expect(screen.getByRole('button', { name: 'SosyoSpark pasaportunu aç' })).toBeOnTheScreen();
});

test('paper texture explicitly fills the entire page instead of using bitmap intrinsic bounds', async () => {
  await render(<PassportTexture security />);
  const texture = screen.getByTestId('passport-texture', { includeHiddenElements: true });
  expect(texture).toHaveStyle({ width: '100%', height: '100%', position: 'absolute' });
  expect(texture.props.bbWidth).toBe('100%');
  expect(texture.props.bbHeight).toBe('100%');
});
