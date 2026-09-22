import type { ManagedEventHostingRound } from '@sosyospark/contracts';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminHostingPage } from './event-hosting-pages';
import {
  hostingAssignment,
  hostingBid,
  hostingOffer,
  hostingRound,
  sealedRound,
} from './admin-hosting.test-fixtures';

// Exercise the existing API helpers and shared contracts, not a replacement client.
const network = vi.fn<typeof fetch>();
const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const failure = (code: string, status = 403) =>
  response({ code, message: 'Request rejected', requestId: 'hosting-test' }, status);

beforeEach(() => {
  network.mockReset();
  vi.stubGlobal('fetch', network);
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }));
  Element.prototype.scrollIntoView ??= () => undefined;
  vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function openRound(round: ManagedEventHostingRound = hostingRound) {
  network.mockResolvedValueOnce(response({ rounds: [round] }));
  network.mockResolvedValueOnce(response({ round }));
  render(<AdminHostingPage locale="tr" />);
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(round.event.title) }));
  return screen.findByRole('region', { name: round.event.title });
}

describe('admin hosting page', () => {
  it('explains the purpose and empty scope without showing an empty two-column workflow', async () => {
    network.mockResolvedValueOnce(response({ rounds: [] }));
    render(<AdminHostingPage locale="tr" />);
    expect(screen.getAllByText('Etkinlikler için ev sahibi seçimi')).toHaveLength(1);
    expect(await screen.findByText('Gösterilecek ev sahipliği süreci yok')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '1. Etkinliği seçin' })).not.toBeInTheDocument();
    expect(network).toHaveBeenCalledExactlyOnceWith(
      '/api/v1/admin/event-hosting/rounds',
      expect.objectContaining({ cache: 'no-store', credentials: 'include' }),
    );
  });

  it('uses labelled numbers and separates requirements, offers and the reason', async () => {
    const detail = await openRound();
    expect(detail).toHaveFocus();
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    const list = screen.getByRole('region', { name: '1. Etkinliği seçin' });
    expect(within(list).getByText('Kayıtlı katılımcı: 24')).toBeInTheDocument();
    expect(within(list).queryByText('24/30')).not.toBeInTheDocument();
    expect(within(list).getByRole('button')).toHaveAttribute('aria-pressed', 'true');
    expect(
      within(detail).getByRole('region', { name: 'Etkinlik ve mekân ihtiyacı' }),
    ).toBeInTheDocument();
    const offers = within(detail).getByRole('region', {
      name: '2. Teklifleri karşılaştırın ve seçim yapın',
    });
    expect(within(offers).getByText(/platforma ev sahipliği ödemesi yoktur/)).toBeInTheDocument();
    expect(
      within(offers).getByRole('textbox', { name: 'Seçim gerekçesi' }),
    ).toHaveAccessibleDescription(/Önce neden bu işletmeyi seçtiğinizi yazın/);
    expect(network.mock.calls[1]).toEqual([
      `/api/v1/admin/event-hosting/rounds/${hostingRound.publicId}`,
      expect.objectContaining({ cache: 'no-store', credentials: 'include' }),
    ]);
  });

  it('scrolls the selected detail into view on mobile', async () => {
    vi.mocked(window.matchMedia).mockReturnValue({ matches: true } as MediaQueryList);
    const detail = await openRound();
    expect(detail).toHaveFocus();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
  });

  it('keeps the required trimmed reason and original host selection payload', async () => {
    await openRound();
    const choose = screen.getByRole('button', { name: 'Bu işletmeyi seç: Park Kafe' });
    fireEvent.click(choose);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'İşletmeyi seçmeden önce seçim gerekçenizi yazın.',
    );
    expect(network).toHaveBeenCalledTimes(2);
    fireEvent.change(screen.getByRole('textbox', { name: 'Seçim gerekçesi' }), {
      target: { value: '  Konumu ve kapasitesi uygun.  ' },
    });
    const assigned = { ...hostingRound, assignment: hostingAssignment, status: 'awarded' };
    network
      .mockResolvedValueOnce(response({ assignment: hostingAssignment }))
      .mockResolvedValueOnce(response({ round: assigned }))
      .mockResolvedValueOnce(response({ rounds: [assigned] }));
    fireEvent.click(choose);
    const result = await screen.findByRole('region', { name: 'Seçim ve ödeme durumu' });
    expect(within(result).getByText('Ev sahipliği kesinleşti')).toBeInTheDocument();
    expect(within(result).getByText('Ödeme durumu: Ödeme gerekmiyor')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bu işletmeyi seç: Park Kafe' })).toBeDisabled();
    expect(screen.queryByRole('textbox', { name: 'Seçim gerekçesi' })).not.toBeInTheDocument();
    const [url, init] = network.mock.calls[2]!;
    expect(url).toBe(`/api/v1/event-hosting/rounds/${hostingRound.publicId}/select-host`);
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      sourceOfferPublicId: hostingOffer.publicId,
      reason: 'Konumu ve kapasitesi uygun.',
    });
  });

  it('uses readable facility and eligibility labels for sealed offers', async () => {
    await openRound(sealedRound);
    const offer = screen.getByRole('article', { name: 'Park Kafe' });
    expect(within(offer).getByText('Şartları karşılamıyor')).toBeInTheDocument();
    expect(
      within(offer).getByText('Karşılanmayan imkân şartları: Çocuk alanı, Servis Türü'),
    ).toBeInTheDocument();
    expect(offer).not.toHaveTextContent('hasKidsArea');
    expect(screen.getByText(/yalnız süper yöneticiye açılır/)).toBeInTheDocument();
  });

  it('does not describe a payment-pending selection as an official assignment', async () => {
    await openRound({
      ...sealedRound,
      assignment: {
        ...hostingAssignment,
        status: 'provisional',
        paymentState: 'payment_pending',
        financialBidAmountKurus: hostingBid.hostingFeeOfferKurus,
      },
    });
    const result = screen.getByRole('region', { name: 'Seçim ve ödeme durumu' });
    expect(within(result).getByText('Ödeme bekleyen seçim')).toBeInTheDocument();
    expect(result).not.toHaveTextContent('Ev sahipliği kesinleşti');
    expect(screen.getByRole('button', { name: 'Bu işletmeyi seç: Park Kafe' })).toBeDisabled();
  });

  it('explains missing offers and unspecified facility requirements', async () => {
    await openRound({ ...hostingRound, offers: [], requiredFacilities: {} });
    expect(screen.getByText('Bu etkinlik için henüz teklif yok')).toBeInTheDocument();
    expect(screen.getByText('Özel bir mekân imkânı şartı belirtilmemiş.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('reports a list load error without pretending the scope is empty', async () => {
    network.mockResolvedValueOnce(failure('FORBIDDEN'));
    render(<AdminHostingPage locale="tr" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Etkinlik listesi yüklenemedi.');
    expect(screen.queryByText('Gösterilecek ev sahipliği süreci yok')).not.toBeInTheDocument();
  });

  it.each([
    ['EVENT_HOSTING_SEALED_BIDS_NOT_REVEALED', 'Kapalı teklifler henüz incelemeye açık değil.'],
    [
      'EVENT_HOSTING_SEALED_BIDS_ADMIN_ONLY',
      'Kapalı tekliflerin ayrıntılarını yalnız süper yönetici inceleyebilir.',
    ],
  ])('explains %s without retaining the previous event offers', async (code, message) => {
    network
      .mockResolvedValueOnce(response({ rounds: [hostingRound, sealedRound] }))
      .mockResolvedValueOnce(response({ round: hostingRound }));
    render(<AdminHostingPage locale="tr" />);
    fireEvent.click(
      await screen.findByRole('button', { name: new RegExp(hostingRound.event.title) }),
    );
    await screen.findByRole('article', { name: 'Park Kafe' });
    network.mockResolvedValueOnce(failure(code));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(sealedRound.event.title) }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByRole('article', { name: 'Park Kafe' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Bu işletmeyi seç: Park Kafe' }),
    ).not.toBeInTheDocument();
  });

  it('shows a selection permission error without reporting success', async () => {
    await openRound();
    fireEvent.change(screen.getByRole('textbox', { name: 'Seçim gerekçesi' }), {
      target: { value: 'Uygun mekân.' },
    });
    network.mockResolvedValueOnce(failure('EVENT_HOSTING_WINNER_SELECTION_FORBIDDEN'));
    fireEvent.click(screen.getByRole('button', { name: 'Bu işletmeyi seç: Park Kafe' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Bu etkinlik için ev sahibi seçme yetkiniz yok.',
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Bu işletmeyi seç: Park Kafe' })).toBeEnabled(),
    );
  });
});
