import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CreditRoundControls } from './credit-round-controls';
import { hostingRound } from './admin-hosting.test-fixtures';

afterEach(() => vi.unstubAllGlobals());
describe('Credit auction admin controls', () => {
  it('locks requirements after first participation and exposes explicit reopening', () => {
    render(
      <CreditRoundControls
        locale="tr"
        round={{
          ...hostingRound,
          financialModel: 'participation_credits',
          requiredParticipationCredits: 3,
          participationLocked: true,
          participationRound: 2,
          status: 'closed',
        }}
        onChanged={vi.fn()}
      />,
    );
    expect(screen.getByRole('spinbutton', { name: 'Gerekli Katılım Hakkı' })).toBeDisabled();
    expect(screen.getByText('İlk işletme katıldığı için miktar değiştirilemez.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Yeniden açılışı onaya gönder' })).toBeVisible();
    expect(screen.getByText(/Tüketilmiş haklar geri verilmez/)).toBeVisible();
  });
  it('updates only the required integer quantity before participation', async () => {
    const updated = {
      ...hostingRound,
      financialModel: 'participation_credits' as const,
      requiredParticipationCredits: 5,
      participationLocked: false,
    };
    const fetcher = vi.fn(
      async () =>
        new Response(JSON.stringify({ code: 'TEST_ERROR', message: 'Test rejection' }), {
          status: 409,
        }),
    );
    vi.stubGlobal('fetch', fetcher);
    render(<CreditRoundControls locale="tr" round={updated} onChanged={vi.fn()} />);
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kaydet' }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
    const [, init] = (fetcher.mock.calls as unknown as [string, RequestInit][])[0]!;
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(String(init.body))).toEqual({ requiredParticipationCredits: 3 });
  });
  it('does not change legacy admin controls', () => {
    const { container } = render(
      <CreditRoundControls locale="tr" round={hostingRound} onChanged={vi.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
