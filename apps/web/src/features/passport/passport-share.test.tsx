import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PassportShare, shareLinks } from './passport-share';
import { updatePassportShare } from './passport-api';
vi.mock('./passport-api', () => ({ updatePassportShare: vi.fn() }));
const shareId = '12345678-1234-4123-8123-123456789abc';
beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
  Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
});
describe('Açık paylaşım izni ve fallback', () => {
  it('ilk tıklama izin açmaz; açık onayla açılır, kapatma linki kaldırır', async () => {
    vi.mocked(updatePassportShare)
      .mockResolvedValueOnce({ enabled: true, shareId })
      .mockResolvedValueOnce({ enabled: false, shareId: null });
    render(<PassportShare initial={{ enabled: false, shareId: null }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pasaportumu Paylaş' }));
    expect(updatePassportShare).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Pasaportumu paylaşılabilir yap' }));
    expect(await screen.findByRole('link', { name: 'WhatsApp' })).toHaveAttribute(
      'href',
      expect.stringContaining(shareId),
    );
    expect(updatePassportShare).toHaveBeenCalledWith(true);
    fireEvent.click(screen.getByRole('button', { name: 'Paylaşımı Kapat' }));
    await screen.findByText('Paylaşım kapatıldı. Eski bağlantı artık çalışmaz.');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
  it('clipboard yoksa seçilebilir link sunar', async () => {
    render(<PassportShare initial={{ enabled: true, shareId }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Linki Kopyala' }));
    expect(await screen.findByLabelText('Paylaşım bağlantısı')).toHaveValue(
      `${window.location.origin}/passport/share/${shareId}?preview=logo-v1`,
    );
  });
  it('native share başarısızsa clipboard fallback çalışır', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: vi.fn().mockRejectedValue(new Error('unsupported')),
    });
    render(<PassportShare initial={{ enabled: true, shareId }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Diğer uygulamalarla paylaş' }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}/passport/share/${shareId}?preview=logo-v1`,
      ),
    );
  });
  it('WhatsApp ve X bağlantıları URL encode edilir', () => {
    const url = 'https://example.test/passport/share/a?b=ç';
    expect(new URL(shareLinks(url).x).searchParams.get('url')).toBe(url);
    expect(new URL(shareLinks(url).whatsapp).searchParams.get('text')).toContain(url);
  });
  it('native paylaşım iptali clipboarda yazmaz', async () => {
    const writeText = vi.fn();
    const share = vi.fn().mockRejectedValue(new DOMException('İptal', 'AbortError'));
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    render(<PassportShare initial={{ enabled: true, shareId }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Diğer uygulamalarla paylaş' }));
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(writeText).not.toHaveBeenCalled();
  });
  it('clipboard reddedilirse elle kopyalama; revoke hatasında bağlantı korunur', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });
    vi.mocked(updatePassportShare).mockRejectedValue(new Error('offline'));
    render(<PassportShare initial={{ enabled: true, shareId }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Linki Kopyala' }));
    expect(await screen.findByLabelText('Paylaşım bağlantısı')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Paylaşımı Kapat' }));
    await screen.findByText('Paylaşım ayarı kaydedilemedi. Lütfen yeniden deneyin.');
    expect(screen.getByRole('link', { name: 'WhatsApp' })).toBeVisible();
  });
});
