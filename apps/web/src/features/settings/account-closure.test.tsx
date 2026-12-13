import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AccountClosure } from './account-closure';

it('submits a reason with confirmation and lets the owner withdraw a pending request', async () => {
  const id = '518a8d69-353e-4881-8855-854089591ca6';
  const record = {
    id,
    replyDueAt: '2027-01-12T00:00:00.000Z',
    rejectionReason: null,
    requestedAt: '2026-12-13T00:00:00.000Z',
    eraseAt: null,
  };
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ request: null }) })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ request: { ...record, status: 'pending' } }),
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => ({ request: { ...record, status: 'cancelled' } }),
    });
  vi.stubGlobal('fetch', fetcher);
  try {
    render(<AccountClosure />);
    const button = screen.getByRole('button', { name: 'Hesabımı kapat' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    fireEvent.click(screen.getByLabelText('Gizlilik veya güvenlik endişelerim var'));
    fireEvent.change(screen.getByLabelText('Mevcut şifren'), { target: { value: 'fixture' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Talebi gönder' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Talebimi geri çek' }));
    expect(await screen.findByText('Talebin geri çekildi.')).toBeVisible();
    expect(JSON.parse(fetcher.mock.calls[1]![1].body)).toEqual({
      confirmed: true,
      password: 'fixture',
      reason: 'privacy',
    });
    expect(fetcher.mock.calls[2]![0]).toBe('/api/v1/account/closure/' + id + '/cancel');
  } finally {
    vi.unstubAllGlobals();
  }
});
