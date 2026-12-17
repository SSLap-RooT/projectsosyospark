import { AppState } from 'react-native';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import * as Location from 'expo-location';
import { useMapPosition } from '../../src/use-map-position';

jest.mock('expo-location', () => ({
  Accuracy: { High: 4 },
  getForegroundPermissionsAsync: jest.fn(),
  watchPositionAsync: jest.fn(),
}));
beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(AppState, { currentState: 'active' });
});
afterEach(() => {
  jest.restoreAllMocks();
});
it('does not open a prompt or start a watch without permission', async () => {
  jest
    .mocked(Location.getForegroundPermissionsAsync)
    .mockResolvedValue({ granted: false } as never);
  const view = await renderHook(useMapPosition);
  expect(Location.getForegroundPermissionsAsync).toHaveBeenCalled();
  expect(view.result.current.me).toBeNull();
  expect(Location.watchPositionAsync).not.toHaveBeenCalled();
  await view.unmount();
});
it('centers once, moves only the dot, stops offscreen and ignores delayed callbacks', async () => {
  const remove = jest.fn();
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({ granted: true } as never);
  jest.mocked(Location.watchPositionAsync).mockResolvedValue({ remove });
  const listener = jest.spyOn(AppState, 'addEventListener');
  const view = await renderHook(useMapPosition);
  await waitFor(() => expect(Location.watchPositionAsync).toHaveBeenCalledTimes(1));
  const report = jest.mocked(Location.watchPositionAsync).mock.calls[0]![1];
  const reportAt = async (latitude: number) => {
    await act(async () =>
      report({
        coords: { latitude, longitude: 30.72 },
        timestamp: Date.now(),
      } as Location.LocationObject),
    );
  };
  await reportAt(36.884);
  await reportAt(36.885);
  expect(view.result.current.focus?.latitude).toBe(36.884);
  expect(view.result.current.me?.latitude).toBe(36.885);
  await act(async () => view.result.current.recenter());
  expect(view.result.current.focus?.latitude).toBe(36.885);
  const change = listener.mock.calls.find((c) => c[0] === 'change')![1] as (s: string) => void;
  await act(async () => change('background'));
  expect(remove).toHaveBeenCalledTimes(1);
  await reportAt(36.886);
  expect(view.result.current.me).toBeNull();
  await view.unmount();
});
