import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchClientSession } from '../auth/client-session';
import { HelpContent } from './help-page';
import { AdminBroadcasts } from './admin-support';
import { supportRequest } from './support-api';

vi.mock('../auth/client-session', () => ({ fetchClientSession: vi.fn() }));
vi.mock('./support-api', () => ({
  supportRequest: vi.fn(),
  SupportApiError: class extends Error {},
}));

describe('help and system broadcasts', () => {
  beforeEach(() => {
    vi.mocked(supportRequest).mockReset();
    vi.mocked(fetchClientSession).mockResolvedValue({ authenticated: false });
    window.history.replaceState({}, '', '/yardim');
  });
  it('shows public rules and login requirement for contact', async () => {
    render(<HelpContent locale="tr" />);
    expect(screen.getByRole('heading', { name: 'Platform kuralları' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nasıl çalışır?' })).toBeInTheDocument();
    expect(
      await screen.findByRole('link', { name: 'Formu göndermek için giriş yapın' }),
    ).toHaveAttribute('href', '/giris');
    expect(screen.queryByRole('button', { name: 'Gönder' })).not.toBeInTheDocument();
  });
  it('prefills advertising and submits the contact request', async () => {
    window.history.replaceState({}, '', '/yardim?topic=advertising#contact');
    vi.mocked(fetchClientSession).mockResolvedValue({
      authenticated: true,
      user: { email: 'owner@example.test' },
    } as Awaited<ReturnType<typeof fetchClientSession>>);
    vi.mocked(supportRequest).mockResolvedValue({
      publicId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    });
    render(<HelpContent locale="tr" />);
    expect(await screen.findByLabelText('Konu türü')).toHaveValue('advertising');
    const actor = userEvent.setup();
    await actor.type(screen.getByLabelText('Başlık'), 'Reklam başvurusu');
    await actor.type(screen.getByLabelText('Mesajınız'), 'İşletmem için reklam vermek istiyorum.');
    await actor.click(screen.getByRole('button', { name: 'Gönder' }));
    await waitFor(() =>
      expect(supportRequest).toHaveBeenCalledWith(
        'support/contact',
        expect.objectContaining({ topic: 'advertising', email: 'owner@example.test' }),
      ),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Talebiniz alındı');
  });
  it('requires confirmation and reuses the same key after a failed send', async () => {
    vi.mocked(supportRequest).mockImplementation(async (_path, body) => {
      if (body) throw new Error('Network interrupted');
      return { broadcasts: [], audienceCount: 3 };
    });
    render(<AdminBroadcasts locale="tr" />);
    await screen.findByText('Aktif kullanıcı sayısı: 3');
    const actor = userEvent.setup();
    await actor.type(screen.getByLabelText('Başlık'), 'Sistem duyurusu');
    await actor.type(screen.getByLabelText('Mesajınız'), 'Yeni platform bilgileri.');
    expect(screen.getByRole('button', { name: 'Gönder' })).toBeDisabled();
    await actor.click(screen.getByRole('checkbox'));
    await actor.click(screen.getByRole('button', { name: 'Gönder' }));
    await screen.findByText(/İşlem tamamlanamadı/);
    await actor.click(screen.getByRole('button', { name: 'Gönder' }));
    const sends = vi.mocked(supportRequest).mock.calls.filter((call) => call[1]);
    expect(sends).toHaveLength(2);
    expect(sends[0]![1]).toEqual(sends[1]![1]);
  });
});
