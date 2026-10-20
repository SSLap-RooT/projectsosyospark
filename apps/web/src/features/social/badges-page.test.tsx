import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { BadgesPage } from './badges-page';

const text = (tr: string) => ({ tr, en: tr, de: tr });
const badges = [
  {
    slug: 'first-event',
    category: 'community',
    name: text('İlk etkinlik'),
    description: text('Etkinliğe katıl.'),
    iconUrl: null,
    earnedAt: '2026-10-18T12:00:00.000Z',
    requirementType: 'event_attendance_count',
    requirementThreshold: 1,
  },
  {
    slug: 'local_reporter',
    category: 'community',
    name: text('SosyoSpark Muhabiri'),
    description: text('Kendi ilinde 10 farklı haberini onaylat.'),
    iconUrl: null,
    earnedAt: null,
    requirementType: 'local_news_approved_count',
    requirementThreshold: 10,
  },
];
afterEach(() => vi.unstubAllGlobals());
describe('member badge catalogue', () => {
  it('shows earning requirements, ownership and the owned-only filter', async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ badges }) });
    vi.stubGlobal('fetch', fetcher);
    render(<BadgesPage locale="tr" messages={getMessages('tr')} />);
    await screen.findByRole('heading', { name: 'SosyoSpark Muhabiri' });
    expect(screen.getAllByText('Nasıl kazanılır?')).toHaveLength(2);
    expect(screen.getByText('2 rozetten 1 tanesini kazandın.')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Rozet koleksiyonun' })).toHaveAttribute(
      'aria-valuenow',
      '1',
    );
    expect(screen.getByText('Henüz kazanılmadı')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Kazandıklarım 1' }));
    expect(screen.getByRole('heading', { name: 'İlk etkinlik' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'SosyoSpark Muhabiri' })).not.toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/badges',
      expect.objectContaining({ cache: 'no-store', credentials: 'include' }),
    );
  });
  it('retries a failed request without pretending the catalogue is empty', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValue({ ok: true, json: async () => ({ badges }) }),
    );
    const messages = getMessages('tr');
    render(<BadgesPage locale="tr" messages={messages} />);
    fireEvent.click(await screen.findByRole('button', { name: messages.shell.retry }));
    expect(await screen.findByRole('heading', { name: 'İlk etkinlik' })).toBeInTheDocument();
  });
});
