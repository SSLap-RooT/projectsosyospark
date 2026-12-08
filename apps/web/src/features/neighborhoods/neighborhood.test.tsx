import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NeighborhoodPage } from './neighborhood-page';
import { PublicWeekly } from './weekly';

afterEach(() => vi.unstubAllGlobals());
describe('neighborhood interactions', () => {
  it('filters by category and links both posts and replies to the author profile', async () => {
    const user = userEvent.setup();
    const item = {
      id: 'p1',
      category: 'meet',
      details: { place: 'Park' },
      title: 'Park buluşması',
      body: 'Merkez',
      name: 'Ece',
      username: 'ece',
      created: '2026-12-01T10:00:00Z',
      counts: [0, 0, 0, 0],
      choice: null,
      replies: 1,
    };
    const fetcher = vi.fn(async (url: string) => ({
      ok: true,
      json: async () =>
        url.endsWith('/settings')
          ? { eligible: true, current: { name: 'Hızırpaşa' }, district: 'Merkez' }
          : url.endsWith('/replies')
            ? [{ id: 'r1', name: 'Can', username: 'can', body: 'Buradayım' }]
            : url.includes('category=alert')
              ? []
              : url.endsWith('/response')
                ? { ok: true }
                : [item],
    }));
    vi.stubGlobal('fetch', fetcher);
    render(<NeighborhoodPage locale="tr" />);
    expect(await screen.findByRole('link', { name: /Ece/ })).toHaveAttribute(
      'href',
      '/kullanici/ece',
    );
    await user.click(screen.getByRole('button', { name: /Yanıtlar/ }));
    expect(await screen.findByRole('link', { name: 'Can' })).toHaveAttribute(
      'href',
      '/kullanici/can',
    );
    await user.click(screen.getByRole('button', { name: /Katılıyorum/ }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Katılıyorum/ })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    await user.selectOptions(
      screen.getByLabelText('Paylaşımları kategoriye göre filtrele'),
      'alert',
    );
    expect(await screen.findByText('Henüz paylaşım yok.')).toBeInTheDocument();
    expect(screen.queryByText(item.title)).toBeNull();
  });
  it('shows guest choices and opens the membership invitation before sending a vote', async () => {
    const user = userEvent.setup();
    const fetcher = vi.fn(async () => ({
      ok: true,
      json: async () => [
        {
          id: 'p',
          district: 'Amasya · Merkez',
          question: 'Nereye gidelim?',
          options: [
            { id: 'o1', body: 'Park', votes: 3 },
            { id: 'o2', body: 'Kale', votes: 1 },
          ],
          totalVotes: 4,
          viewerOptionId: null,
          active: true,
          closedAt: null,
        },
      ],
    }));
    vi.stubGlobal('fetch', fetcher);
    render(<PublicWeekly locale="tr" />);
    await user.click(await screen.findByRole('button', { name: /Park/ }));
    expect(screen.getByText('75% · 3')).toBeInTheDocument();
    expect(screen.getByText('25% · 1')).toBeInTheDocument();
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
