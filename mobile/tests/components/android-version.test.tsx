import { checkAndroidVersion } from '../../src/android-version';

afterEach(() => {
  jest.restoreAllMocks();
});

test('anonymous version check rejects stale or inconsistent decisions', async () => {
  const signal = new AbortController().signal;
  const response = (versionCode: number, minimumVersionCode: number, updateRequired: boolean) =>
    ({
      ok: true,
      json: async () => ({ versionCode, minimumVersionCode, updateRequired }),
    }) as Response;
  const fetcher = jest
    .spyOn(global, 'fetch')
    .mockResolvedValueOnce(response(42, 42, false))
    .mockResolvedValueOnce(response(42, 43, true))
    .mockResolvedValueOnce(response(43, 43, false))
    .mockResolvedValueOnce(response(42, 43, false));
  await expect(checkAndroidVersion(undefined, signal)).rejects.toThrow();
  expect(fetcher).not.toHaveBeenCalled();
  await expect(checkAndroidVersion(42, signal)).resolves.toBe('current');
  expect(fetcher).toHaveBeenCalledWith(
    expect.stringMatching(/\/api\/v1\/mobile\/android-version\?versionCode=42$/),
    expect.objectContaining({ credentials: 'omit', method: 'GET' }),
  );
  await expect(checkAndroidVersion(42, signal)).resolves.toBe('required');
  await expect(checkAndroidVersion(42, signal)).rejects.toThrow();
  await expect(checkAndroidVersion(42, signal)).rejects.toThrow();
});
