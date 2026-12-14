import React from 'react';
import { AppState, Linking, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AndroidReleaseGate } from '../../src/play-update-gate';

jest.mock('expo-modules-core', () => ({
  ...jest.requireActual('expo-modules-core'),
  requireOptionalNativeModule: jest.fn(() => ({
    check: () => mockCheck(),
    openStore: () => mockStore(),
  })),
}));
jest.mock('expo-secure-store', () => ({}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }),
}));

const mockCheck = jest.fn();
const mockStore = jest.fn();
const app = (
  <AndroidReleaseGate>
    <Text>private</Text>
  </AndroidReleaseGate>
);
let change: (state: string) => void;
beforeEach(() => {
  mockCheck.mockReset();
  mockStore.mockReset();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    change = listener;
    return { remove: jest.fn() };
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('no shell until Play confirms this build is current, including after a failed check', async () => {
  mockCheck.mockRejectedValueOnce(new Error()).mockResolvedValueOnce('current');
  await render(app);
  expect(screen.queryByText('private')).toBeNull();
  await fireEvent.press(screen.getByText('Tekrar dene'));
  expect(screen.getByText('private')).toBeOnTheScreen();
});

test('store navigation and returning without installing cannot bypass a confirmed update', async () => {
  mockCheck.mockResolvedValueOnce('required').mockResolvedValue('current');
  mockStore.mockResolvedValueOnce(undefined);
  await render(app);
  expect(screen.queryByText('private')).toBeNull();
  expect(screen.queryByText('Tekrar dene')).toBeNull();
  await fireEvent.press(screen.getByText('Güncelle'));
  expect(mockStore).toHaveBeenCalledTimes(1);
  await act(async () => {
    change('background');
    change('active');
  });
  expect(screen.getByText('Güncelle')).toBeOnTheScreen();
  expect(screen.queryByText('private')).toBeNull();
});

test('unavailable Play Store uses the fixed web link and never unlocks the shell', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error());
  mockCheck.mockResolvedValue('required');
  mockStore.mockRejectedValueOnce(new Error());
  await render(app);
  await fireEvent.press(screen.getByText('Güncelle'));
  expect(open).toHaveBeenCalledWith(
    'https://play.google.com/store/apps/details?id=com.sosyospark.app',
  );
  expect(screen.getByText(/Google Play açılamadı/)).toBeOnTheScreen();
  expect(screen.queryByText('private')).toBeNull();
});

test('resume rechecks Play and ignores out-of-order successful callbacks', async () => {
  let resolve!: (result: string) => void;
  mockCheck
    .mockResolvedValueOnce('current')
    .mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    )
    .mockResolvedValueOnce('required');
  await render(app);
  expect(screen.getByText('private')).toBeOnTheScreen();
  await act(async () => {
    change('background');
    change('active');
  });
  expect(screen.getByLabelText('Sürüm kontrol ediliyor…')).toBeOnTheScreen();
  await act(async () => {
    change('background');
    change('active');
  });
  await act(async () => resolve('current'));
  expect(screen.queryByText('private')).toBeNull();
  expect(screen.getByText('Güncelle')).toBeOnTheScreen();
});

test('a timeout or unknown response stays locked, then retries and checks during use', async () => {
  jest.useFakeTimers();
  mockCheck
    .mockImplementationOnce(() => new Promise(() => {}))
    .mockResolvedValueOnce('unknown')
    .mockResolvedValueOnce('current')
    .mockResolvedValueOnce('required');
  await render(app);
  expect(screen.queryByText('private')).toBeNull();
  async function advance(ms: number) {
    await act(async () => {
      jest.advanceTimersByTime(ms);
    });
  }
  await advance(12000);
  expect(screen.getByText('Tekrar dene')).toBeOnTheScreen();
  await advance(30000);
  expect(screen.queryByText('private')).toBeNull();
  await advance(30000);
  expect(screen.getByText('private')).toBeOnTheScreen();
  await advance(15 * 60_000);
  expect(screen.getByText('Güncelle')).toBeOnTheScreen();
  expect(screen.queryByText('private')).toBeNull();
});
