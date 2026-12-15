import React from 'react';
import { AppState, Linking, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AndroidReleaseGate } from '../../src/play-update-gate';

jest.mock('expo-modules-core', () => ({
  ...jest.requireActual('expo-modules-core'),
  requireOptionalNativeModule: jest.fn(() => ({
    versionCode: 42,
    check: () => mockCheck(),
    openStore: () => mockStore(),
  })),
}));
jest.mock('expo-secure-store', () => ({}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 48, left: 0, right: 0 }),
}));

jest.mock('../../src/android-version', () => ({
  checkAndroidVersion: (code: number, signal: AbortSignal) => mockPolicy(code, signal),
}));
const mockPolicy = jest.fn();
const mockCheck = jest.fn();
const mockStore = jest.fn();
const app = (
  <AndroidReleaseGate>
    <Text>private</Text>
  </AndroidReleaseGate>
);
let change: (state: string) => void;
beforeEach(() => {
  mockPolicy.mockReset().mockResolvedValue('current');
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

test('server minimum overrides stale Play availability and can be rolled back', async () => {
  jest.useFakeTimers();
  mockCheck.mockResolvedValue('current');
  mockPolicy.mockResolvedValueOnce('required').mockRejectedValueOnce(new Error());
  await render(app);
  expect(mockPolicy).toHaveBeenCalledWith(42, expect.anything());
  expect(screen.getByText('Güncelle')).toBeOnTheScreen();
  expect(screen.queryByText('private')).toBeNull();
  await act(async () => {
    jest.advanceTimersByTime(30_000);
  });
  expect(screen.getByText('Güncelle')).toBeOnTheScreen();
  await act(async () => {
    jest.advanceTimersByTime(30_000);
  });
  expect(screen.getByText('private')).toBeOnTheScreen();
});

test('server can block immediately even if Play hangs', async () => {
  mockCheck.mockImplementation(() => new Promise(() => {}));
  mockPolicy.mockResolvedValue('required');
  await render(app);
  expect(screen.getByText('Güncelle')).toBeOnTheScreen();
  expect(screen.queryByText('private')).toBeNull();
});

test('server outage cannot authorize access or hide an available Play update', async () => {
  mockCheck.mockResolvedValueOnce('current').mockResolvedValue('required');
  mockPolicy.mockRejectedValue(new Error());
  await render(app);
  expect(screen.queryByText('private')).toBeNull();
  await fireEvent.press(screen.getByText('Tekrar dene'));
  expect(screen.getByText('Güncelle')).toBeOnTheScreen();
});
