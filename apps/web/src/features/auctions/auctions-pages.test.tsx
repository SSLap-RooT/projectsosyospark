import type { Event } from '@sosyospark/contracts';
import type { AdminAuction } from '@sosyospark/contracts/auctions';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as AuctionsApi from './auctions-api';
import type * as EventsApi from '../events/events-api';
import { AuctionAdminForm } from './auction-admin-form';
import { AdminAuctionsPage } from './auctions-pages';
import { text } from './auction-shared';
import { adminAuctionCopy } from './admin-auction-copy';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('./auctions-api', async (importOriginal) => ({
  ...(await importOriginal<typeof AuctionsApi>()),
  fetchAdminAuctions: vi.fn(),
  createAuction: vi.fn(),
  updateAuction: vi.fn(),
}));

vi.mock('../events/events-api', async (importOriginal) => ({
  ...(await importOriginal<typeof EventsApi>()),
  fetchEvents: vi.fn(),
}));

const { fetchAdminAuctions, createAuction, updateAuction } = await import('./auctions-api');
const { fetchEvents } = await import('../events/events-api');

const t = text.tr;
// Alan etiketleri yardım metnini de kapsar; erişilebilir ad bu yüzden baştan eşlenir.
const descriptionLabel = new RegExp(`^${t.orgDescription}`);
const creditsLabel = new RegExp(`^${t.credits}`);
const capacityLabel = new RegExp(`^${t.capacity}`);

const draftAuction = {
  publicId: '00000000-0000-4000-8000-0000000000a1',
  eventTitle: 'Taslak Etkinlik',
  status: 'draft',
  closesAt: '2099-05-01T12:00:00.000Z',
  bidSummaryVisible: true,
  bidCount: 0,
  minimumCapacity: 50,
  organization: { provinceName: 'Antalya', districtName: 'Muratpaşa' },
} as AdminAuction;

const openAuction = {
  publicId: '00000000-0000-4000-8000-0000000000a2',
  eventTitle: 'Açık Etkinlik',
  status: 'open',
  closesAt: '2099-05-02T12:00:00.000Z',
  bidSummaryVisible: false,
  bidCount: null,
  minimumCapacity: 50,
  organization: { provinceName: 'Antalya', districtName: 'Muratpaşa' },
} as AdminAuction;

const event = {
  publicId: '00000000-0000-4000-8000-0000000000b1',
  title: 'İhale Etkinliği',
  startsAt: '2099-05-01T10:00:00.000Z',
  endsAt: '2099-05-01T12:00:00.000Z',
  venueName: 'Salon',
  districtName: 'Muratpaşa',
  provinceName: 'Antalya',
  capacity: 120,
  category: { slug: 'community', nameKey: 'community' },
} as Event;

beforeEach(() => {
  vi.mocked(fetchAdminAuctions).mockReset();
  vi.mocked(createAuction).mockReset();
  vi.mocked(updateAuction).mockReset();
  vi.mocked(fetchEvents).mockReset();
  vi.mocked(fetchEvents).mockResolvedValue({
    events: [event],
    nextCursor: null,
  } as Awaited<ReturnType<typeof fetchEvents>>);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('admin auction list', () => {
  it('filters the list by status and asks the server for that status', async () => {
    vi.mocked(fetchAdminAuctions).mockResolvedValue({
      auctions: [draftAuction, openAuction],
      nextCursor: null,
    });
    render(<AdminAuctionsPage locale="tr" />);
    expect(await screen.findByText('Taslak Etkinlik')).toBeInTheDocument();
    expect(fetchAdminAuctions).toHaveBeenCalledWith({ limit: 20 });

    vi.mocked(fetchAdminAuctions).mockResolvedValue({ auctions: [openAuction], nextCursor: null });
    fireEvent.change(screen.getByLabelText(t.filterStatus), { target: { value: 'open' } });
    fireEvent.click(screen.getByRole('button', { name: adminAuctionCopy.tr.apply }));

    await waitFor(() =>
      expect(fetchAdminAuctions).toHaveBeenLastCalledWith({ limit: 20, status: 'open' }),
    );
    expect(await screen.findByText('Açık Etkinlik')).toBeInTheDocument();
    expect(screen.queryByText('Taslak Etkinlik')).not.toBeInTheDocument();
  });

  it('explains an empty filtered list and clears the filter on request', async () => {
    vi.mocked(fetchAdminAuctions).mockResolvedValue({ auctions: [openAuction], nextCursor: null });
    render(<AdminAuctionsPage locale="tr" />);
    await screen.findByText('Açık Etkinlik');

    vi.mocked(fetchAdminAuctions).mockResolvedValue({ auctions: [], nextCursor: null });
    fireEvent.change(screen.getByLabelText(t.filterStatus), { target: { value: 'awarded' } });
    fireEvent.click(screen.getByRole('button', { name: adminAuctionCopy.tr.apply }));
    expect(await screen.findByText(adminAuctionCopy.tr.noMatches)).toBeInTheDocument();

    vi.mocked(fetchAdminAuctions).mockResolvedValue({ auctions: [openAuction], nextCursor: null });
    fireEvent.click(screen.getByRole('button', { name: t.clearFilter }));
    expect(await screen.findByText('Açık Etkinlik')).toBeInTheDocument();
    expect(fetchAdminAuctions).toHaveBeenLastCalledWith({ limit: 20 });
  });

  it('uses the localized load-more label from the shared dictionary', async () => {
    vi.mocked(fetchAdminAuctions).mockResolvedValue({
      auctions: [openAuction],
      nextCursor: draftAuction.publicId,
    });
    render(<AdminAuctionsPage locale="de" />);
    expect(await screen.findByRole('button', { name: text.de.loadMore })).toBeInTheDocument();
    expect(screen.queryByText('Daha fazla göster')).not.toBeInTheDocument();
  });
});

describe('admin auction form', () => {
  /** Etkinlik listesi yüklendikten sonra seçim yapılabilir. */
  async function pickEvent() {
    await screen.findByRole('option', { name: event.title });
    fireEvent.change(screen.getByLabelText(t.event), { target: { value: event.publicId } });
  }

  function onStepOne() {
    return screen.queryByLabelText(capacityLabel) === null;
  }

  async function advanceToLastStep() {
    await pickEvent();
    fireEvent.change(screen.getByLabelText(descriptionLabel), {
      target: { value: 'Yerel işletmede sohbet ve ikram düzeni kurmak isteyen bir etkinlik.' },
    });
    fireEvent.click(screen.getByRole('button', { name: t.next }));
    fireEvent.click(await screen.findByRole('button', { name: t.next }));
    fireEvent.click(await screen.findByRole('button', { name: t.next }));
  }

  it('blocks the first step with readable messages instead of failing on save', async () => {
    render(<AuctionAdminForm locale="tr" />);
    fireEvent.click(screen.getByRole('button', { name: t.next }));

    const alerts = screen.getAllByRole('alert').map((node) => node.textContent);
    expect(alerts).toContain(t.selectEvent);
    expect(alerts).toContain(t.requiredField);
    expect(screen.getByText(t.fixErrors)).toBeInTheDocument();
    // Adım değişmedi ve hiçbir istek gönderilmedi.
    expect(screen.getByLabelText(t.event)).toHaveFocus();
    expect(onStepOne()).toBe(true);
    expect(createAuction).not.toHaveBeenCalled();
  });

  it('rejects a short organization description', async () => {
    render(<AuctionAdminForm locale="tr" />);
    await pickEvent();
    fireEvent.change(screen.getByLabelText(descriptionLabel), { target: { value: 'Kısa' } });
    fireEvent.click(screen.getByRole('button', { name: t.next }));

    expect(screen.getAllByRole('alert').map((node) => node.textContent)).toContain(
      t.descriptionTooShort,
    );
    expect(onStepOne()).toBe(true);
  });

  it('validates the closing date before saving and sends the entered values', async () => {
    vi.mocked(createAuction).mockResolvedValue({
      publicId: openAuction.publicId,
    } as Awaited<ReturnType<typeof createAuction>>);
    render(<AuctionAdminForm locale="tr" />);
    await advanceToLastStep();

    const opens = '2099-05-02T10:00';
    const closes = '2099-05-01T10:00';
    fireEvent.change(screen.getByLabelText(t.opensAt), { target: { value: opens } });
    fireEvent.change(screen.getByLabelText(t.closesAt), { target: { value: closes } });
    fireEvent.click(screen.getByRole('button', { name: t.save }));
    expect(screen.getByRole('alert')).toHaveTextContent(t.closesBeforeOpens);
    expect(createAuction).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(t.closesAt), { target: { value: '2099-05-03T10:00' } });
    fireEvent.click(screen.getByRole('button', { name: t.save }));
    await waitFor(() => expect(createAuction).toHaveBeenCalledOnce());
    expect(vi.mocked(createAuction).mock.calls[0]![0]).toMatchObject({
      eventPublicId: event.publicId,
      scope: 'province',
      minimumCapacity: 50,
      requiredParticipationCredits: 1,
      organizationDescription:
        'Yerel işletmede sohbet ve ikram düzeni kurmak isteyen bir etkinlik.',
      codeHolderBenefits: [],
    });
  });

  it('reports a rejected save without losing the entered values', async () => {
    vi.mocked(createAuction).mockRejectedValue(new Error('Auctions offline'));
    render(<AuctionAdminForm locale="tr" />);
    await advanceToLastStep();
    fireEvent.change(screen.getByLabelText(t.opensAt), { target: { value: '2099-05-02T10:00' } });
    fireEvent.change(screen.getByLabelText(t.closesAt), { target: { value: '2099-05-03T10:00' } });
    fireEvent.click(screen.getByRole('button', { name: t.save }));

    expect(await screen.findByText(t.error)).toBeInTheDocument();
    // Değerler korunur ve sihirbaz son adımda kalır.
    expect(screen.getByLabelText(t.opensAt)).toHaveValue('2099-05-02T10:00');
    expect(screen.getByRole('button', { name: t.save })).toBeEnabled();
    expect(screen.queryByRole('button', { name: t.addBenefit })).not.toBeInTheDocument();
  });

  it('locks the participation credits once bidding started', () => {
    const existing = {
      publicId: openAuction.publicId,
      eventPublicId: event.publicId,
      participationLocked: true,
      scope: 'province',
      minimumCapacity: 50,
      requiredParticipationCredits: 2,
      requiredFacilities: {},
      codeHolderBenefits: [],
      opensAt: '2099-05-01T10:00:00.000Z',
      closesAt: '2099-05-02T10:00:00.000Z',
      paymentWindowHours: 24,
      financialModel: 'participation_credit',
      organization: {
        description: 'Yerel işletmede sohbet ve ikram düzeni kurmak isteyen etkinlik.',
        eventStartsAt: '2099-05-01T10:00:00.000Z',
        eventEndsAt: '2099-05-01T12:00:00.000Z',
        venueName: 'Salon',
        provinceName: 'Antalya',
        estimatedAttendees: 120,
        categorySlug: 'community',
        categoryNameKey: 'community',
      },
    } as unknown as AdminAuction;
    render(<AuctionAdminForm locale="tr" existing={existing} />);

    fireEvent.click(screen.getByRole('button', { name: t.next }));
    const credits = screen.getByLabelText(creditsLabel);
    expect(credits).toBeDisabled();
    expect(screen.getByText(t.creditsLocked)).toBeInTheDocument();
    expect(updateAuction).not.toHaveBeenCalled();
  });
});
