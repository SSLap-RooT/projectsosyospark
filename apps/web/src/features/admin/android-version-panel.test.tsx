import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { AndroidVersionPanel } from './android-version-panel';

afterEach(() => vi.unstubAllGlobals());
it('requires availability confirmation on increases and prevents saving stale edits', async () => {
  const response = (minimumVersionCode: number, revision: number) => ({
    ok: true,
    json: async () => ({ minimumVersionCode, revision }),
  });
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(response(1, 0))
    .mockResolvedValueOnce(response(42, 1))
    .mockResolvedValueOnce({ status: 409 });
  vi.stubGlobal('fetch', fetcher);
  const actor = userEvent.setup();
  render(<AndroidVersionPanel locale="tr" />);
  await actor.click(await screen.findByText('Android güncellemeleri'));
  const input = screen.getByLabelText(/Minimum sürüm kodu/);
  await waitFor(() => expect(input).toHaveValue('1'));
  const save = screen.getByRole('button', { name: 'Kaydet' });
  await actor.clear(input);
  await actor.type(input, '42');
  expect(save).toBeDisabled();
  await actor.click(screen.getByRole('checkbox'));
  await actor.click(save);
  expect(fetcher).toHaveBeenLastCalledWith(
    '/api/v1/admin/android-version',
    expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ minimumVersionCode: 42, revision: 0 }),
    }),
  );
  await screen.findByText('Minimum sürüm kodu kaydedildi.');
  await actor.clear(input);
  await actor.type(input, '1');
  await actor.click(save);
  expect(await screen.findByRole('alert')).toHaveTextContent('başka bir oturumda');
  expect(save).toBeDisabled();
});
