import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ClosureQueuePanel } from './account-controls';

it('shows the statutory deadline and requires a reason and reply reference before rejecting', async () => {
  const record = {
    id: 'c1395a2a-9c95-45d4-b4b5-582f9c9f5bfc',
    userId: 'de4abc95-b59c-4400-b2ea-7774f710bc49',
    username: 'member',
    reason: 'privacy',
    requestedAt: '2021-01-01T00:00:00.000Z',
    replyDueAt: '2021-01-31T00:00:00.000Z',
    status: 'pending',
    rejectionReason: null,
    eraseAt: null,
    preservedUntil: null,
  };
  const fetcher = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => ({ requests: [record] }) });
  vi.stubGlobal('fetch', fetcher);
  vi.stubGlobal('confirm', () => true);
  const changed = vi.fn();
  const view = render(<ClosureQueuePanel onChanged={changed} />);
  try {
    fireEvent.click(await screen.findByText(/Acil başvuru/));
    expect(screen.getByText(/Yanıt süresi geçti/)).toBeVisible();
    fireEvent.change(screen.getByLabelText('Karar'), { target: { value: 'reject' } });
    const button = screen.getByRole('button', { name: 'Reddet' });
    fireEvent.submit(button.closest('form')!);
    expect(fetcher).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText(/Gönderilen yanıtın/), {
      target: { value: 'TEST-001' },
    });
    fireEvent.change(screen.getByLabelText(/ret gerekçesi/), {
      target: { value: 'Yasal yükümlülük örnek kayıt.' },
    });
    fireEvent.click(button);
    await waitFor(() => expect(changed).toHaveBeenCalledOnce());
    expect(JSON.parse(fetcher.mock.calls[1]![1].body)).toEqual({
      decision: 'reject',
      responseReference: 'TEST-001',
      rejectionReason: 'Yasal yükümlülük örnek kayıt.',
    });
  } finally {
    view.unmount();
    vi.unstubAllGlobals();
  }
});
