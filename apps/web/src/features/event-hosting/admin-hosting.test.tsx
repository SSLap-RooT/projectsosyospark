import type { ManagedEventHostingRound } from '@sosyospark/contracts';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminHostingCopy } from './admin-hosting-copy';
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

const t = adminHostingCopy.tr;

beforeEach(() => {
  network.mockReset();
  vi.stubGlobal('fetch', network);
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: false }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Listeyi yükler, satıra tıklar ve açılan ayrıntı panelini döndürür. */
async function openRound(round: ManagedEventHostingRound = hostingRound) {
  network.mockResolvedValueOnce(response({ rounds: [round] }));
  network.mockResolvedValueOnce(response({ round }));
  render(<AdminHostingPage locale="tr" />);
  fireEvent.click(
    await screen.findByRole('button', { name: `${t.openDetails}: ${round.event.title}` }),
  );
  const dialog = await screen.findByRole('dialog', { name: round.event.title });
  // Panel, ayrıntı isteği çözülmeden önce de açılır; özet bölümü ancak veri
  // geldiğinde çizildiği için testler bunu bekler.
  await within(dialog).findByRole('region', { name: t.offers });
  return dialog;
}

function openTab(label: string) {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${label}`) }));
}

describe('admin hosting page', () => {
  it('explains the purpose and empty scope without showing an empty workflow', async () => {
    network.mockResolvedValueOnce(response({ rounds: [] }));
    render(<AdminHostingPage locale="tr" />);
    expect(screen.getAllByText('Etkinlikler için ev sahibi seçimi')).toHaveLength(1);
    expect(await screen.findByText('Gösterilecek ev sahipliği süreci yok')).toBeInTheDocument();
    // Boş kapsamda açılacak bir kayıt yok: ne panel ne de satır tetikleyicisi.
    expect(screen.getByRole('region', { name: '1. Etkinliği seçin' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Ayrıntıları aç/ })).not.toBeInTheDocument();
    expect(network).toHaveBeenCalledExactlyOnceWith(
      '/api/v1/admin/event-hosting/rounds',
      expect.objectContaining({ cache: 'no-store', credentials: 'include' }),
    );
  });

  it('uses labelled numbers and separates requirements, offers and the reason', async () => {
    network.mockResolvedValueOnce(response({ rounds: [hostingRound] }));
    network.mockResolvedValueOnce(response({ round: hostingRound }));
    render(<AdminHostingPage locale="tr" />);
    const trigger = await screen.findByRole('button', {
      name: `${t.openDetails}: ${hostingRound.event.title}`,
    });
    // Satır ham "24/30" yerine etiketli sayı gösterir.
    expect(trigger).toHaveTextContent('Kayıtlı katılımcı: 24');
    expect(trigger).not.toHaveTextContent('24/30');
    fireEvent.click(trigger);
    const detail = await screen.findByRole('dialog', { name: hostingRound.event.title });
    expect(await within(detail).findByRole('region', { name: t.offers })).toBeInTheDocument();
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

  it('separates event details from offers and results', async () => {
    const detail = await openRound();
    openTab(t.tabEvent);
    const summary = within(detail).getByRole('region', { name: 'Etkinlik ve mekân ihtiyacı' });
    expect(within(summary).getByText('Mekânda gereken en az kapasite')).toBeInTheDocument();

    openTab(t.tabResult);
    expect(
      within(detail).queryByRole('region', { name: 'Etkinlik ve mekân ihtiyacı' }),
    ).not.toBeInTheDocument();
    expect(
      within(detail).queryByRole('region', { name: '2. Teklifleri karşılaştırın ve seçim yapın' }),
    ).not.toBeInTheDocument();
    expect(
      within(detail).getByText('Bu etkinlik için henüz ev sahibi seçilmedi'),
    ).toBeInTheDocument();
  });

  it('keeps the required trimmed reason and original host selection payload', async () => {
    const detail = await openRound();
    const choose = within(detail).getByRole('button', { name: 'Bu işletmeyi seç: Park Kafe' });
    fireEvent.click(choose);
    expect(within(detail).getByRole('alert')).toHaveTextContent(
      'İşletmeyi seçmeden önce seçim gerekçenizi yazın.',
    );
    expect(network).toHaveBeenCalledTimes(2);
    fireEvent.change(within(detail).getByRole('textbox', { name: 'Seçim gerekçesi' }), {
      target: { value: '  Konumu ve kapasitesi uygun.  ' },
    });
    const assigned = { ...hostingRound, assignment: hostingAssignment, status: 'awarded' };
    network
      .mockResolvedValueOnce(response({ assignment: hostingAssignment }))
      .mockResolvedValueOnce(response({ round: assigned }))
      .mockResolvedValueOnce(response({ rounds: [assigned] }));
    fireEvent.click(choose);
    // Seçimden sonra panel sonucu gösterir.
    const result = await screen.findByRole('region', { name: 'Seçim ve ödeme durumu' });
    expect(within(result).getByText('Ev sahipliği kesinleşti')).toBeInTheDocument();
    expect(within(result).getByText('Ödeme durumu: Ödeme gerekmiyor')).toBeInTheDocument();
    openTab(t.tabOffers);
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
    const detail = await openRound(sealedRound);
    const offer = within(detail).getByRole('article', { name: 'Park Kafe' });
    expect(within(offer).getByText('Şartları karşılamıyor')).toBeInTheDocument();
    const choose = within(offer).getByRole('button', { name: 'Bu işletmeyi seç: Park Kafe' });
    expect(choose).toBeDisabled();
    fireEvent.click(choose);
    expect(network).toHaveBeenCalledTimes(2);
    expect(
      within(offer).getByText('Karşılanmayan imkân şartları: Çocuk alanı, Servis Türü'),
    ).toBeInTheDocument();
    expect(offer).not.toHaveTextContent('hasKidsArea');
    expect(within(detail).getByText(/yalnız süper yöneticiye açılır/)).toBeInTheDocument();
  });

  it.each(['open', 'draft', 'cancelled'] as const)(
    'prevents host selection while the round is %s',
    async (status) => {
      const detail = await openRound({ ...hostingRound, status });
      expect(
        within(detail).getByRole('button', { name: 'Bu işletmeyi seç: Park Kafe' }),
      ).toBeDisabled();
    },
  );

  it.each(['withdrawn', 'disqualified', 'not_selected', 'payment_defaulted'] as const)(
    'prevents selection of a %s offer',
    async (status) => {
      const detail = await openRound({
        ...hostingRound,
        offers: [{ ...hostingOffer, status }],
      });
      expect(
        within(detail).getByRole('button', { name: 'Bu işletmeyi seç: Park Kafe' }),
      ).toBeDisabled();
    },
  );

  it('allows an eligible replacement after the previous host defaults on payment', async () => {
    const detail = await openRound({
      ...sealedRound,
      status: 'payment_defaulted',
      assignment: { ...hostingAssignment, status: 'cancelled' },
      bids: [
        {
          ...hostingBid,
          eligibility: {
            ...hostingBid.eligibility,
            eligible: true,
            reasons: [],
            missingFacilityKeys: [],
          },
        },
      ],
    });
    expect(
      within(detail).getByRole('button', { name: 'Bu işletmeyi seç: Park Kafe' }),
    ).toBeEnabled();
    expect(within(detail).getByRole('textbox', { name: 'Seçim gerekçesi' })).toBeVisible();
  });

  it('does not describe a payment-pending selection as an official assignment', async () => {
    const detail = await openRound({
      ...sealedRound,
      assignment: {
        ...hostingAssignment,
        status: 'provisional',
        paymentState: 'payment_pending',
        financialBidAmountKurus: hostingBid.hostingFeeOfferKurus,
      },
    });
    openTab(t.tabResult);
    const result = within(detail).getByRole('region', { name: 'Seçim ve ödeme durumu' });
    expect(within(result).getByText('Ödeme bekleyen seçim')).toBeInTheDocument();
    expect(result).not.toHaveTextContent('Ev sahipliği kesinleşti');
    openTab(t.tabOffers);
    expect(
      within(detail).getByRole('button', { name: 'Bu işletmeyi seç: Park Kafe' }),
    ).toBeDisabled();
  });

  it('explains missing offers and unspecified facility requirements', async () => {
    const detail = await openRound({ ...hostingRound, offers: [], requiredFacilities: {} });
    expect(within(detail).getByText('Bu etkinlik için henüz teklif yok')).toBeInTheDocument();
    openTab(t.tabEvent);
    expect(
      within(detail).getByText('Özel bir mekân imkânı şartı belirtilmemiş.'),
    ).toBeInTheDocument();
    expect(within(detail).queryByRole('textbox')).not.toBeInTheDocument();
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
      await screen.findByRole('button', {
        name: `${t.openDetails}: ${hostingRound.event.title}`,
      }),
    );
    await screen.findByRole('article', { name: 'Park Kafe' });
    // Panel modal: başka bir etkinliğe geçmeden önce kapatılır.
    fireEvent.click(screen.getByRole('button', { name: t.closeDetails }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    network.mockResolvedValueOnce(failure(code));
    fireEvent.click(
      screen.getByRole('button', { name: `${t.openDetails}: ${sealedRound.event.title}` }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByRole('article', { name: 'Park Kafe' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Bu işletmeyi seç: Park Kafe' }),
    ).not.toBeInTheDocument();
  });

  it('shows a selection permission error without reporting success', async () => {
    const detail = await openRound();
    fireEvent.change(within(detail).getByRole('textbox', { name: 'Seçim gerekçesi' }), {
      target: { value: 'Uygun mekân.' },
    });
    network.mockResolvedValueOnce(failure('EVENT_HOSTING_WINNER_SELECTION_FORBIDDEN'));
    fireEvent.click(within(detail).getByRole('button', { name: 'Bu işletmeyi seç: Park Kafe' }));
    expect(await within(detail).findByRole('alert')).toHaveTextContent(
      'Bu etkinlik için ev sahibi seçme yetkiniz yok.',
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        within(detail).getByRole('button', { name: 'Bu işletmeyi seç: Park Kafe' }),
      ).toBeEnabled(),
    );
  });

  it('shows participation right settings on their own tab for credit auctions', async () => {
    const detail = await openRound({
      ...hostingRound,
      financialModel: 'participation_credits',
      requiredParticipationCredits: 3,
      participationLocked: true,
    });
    // Ayar bölümü teklif listesinin üstüne yığılmaz; kendi sekmesinde durur.
    expect(within(detail).queryByRole('region', { name: t.creditsTitle })).not.toBeInTheDocument();
    openTab(t.tabCredits);
    const credits = within(detail).getByRole('region', { name: t.creditsTitle });
    expect(within(credits).getByRole('spinbutton', { name: t.creditsLabel })).toBeDisabled();
    expect(within(credits).getByText(t.creditsLocked)).toBeInTheDocument();
  });

  it('closes the detail panel without leaving the list behind', async () => {
    const detail = await openRound();
    fireEvent.click(within(detail).getByRole('button', { name: t.closeDetails }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('region', { name: '1. Etkinliği seçin' })).toBeInTheDocument();
  });
});
