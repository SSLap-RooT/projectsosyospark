import type { Event } from '@sosyospark/contracts';
import { adminAuctionSchema, type AdminAuction } from '@sosyospark/contracts/auctions';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as AuctionsApi from './auctions-api';
import type * as EventsApi from '../events/events-api';
import { AuctionAdminForm } from './auction-admin-form';
import { AdminAuctionsPage } from './auctions-pages';
import { text } from './auction-shared';
import { adminAuctionCopy } from './admin-auction-copy';
import { hostingReviewCopy } from '../event-hosting/hosting-review';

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

const draftAuction = adminAuctionSchema.parse({
  publicId: '00000000-0000-4000-8000-0000000000a1',
  eventPublicId: '00000000-0000-4000-8000-0000000000b1',
  eventSlug: 'ihale-etkinligi',
  eventTitle: 'Taslak Etkinlik',
  eventStatus: 'published',
  status: 'draft',
  approvalStatus: 'pending_approval',
  financialModel: 'participation_credits',
  requiredParticipationCredits: 2,
  participationLocked: false,
  scope: 'province',
  provinceId: '00000000-0000-4000-8000-0000000000c1',
  districtId: null,
  opensAt: '2099-05-01T10:00:00.000Z',
  closesAt: '2099-05-01T12:00:00.000Z',
  paymentWindowHours: 24,
  requiredAmenities: [],
  requiredFacilities: {},
  codeHolderBenefits: [],
  bidSummaryVisible: true,
  bidCount: 0,
  minimumCapacity: 50,
  organization: {
    description: 'Yerel işletmede sohbet ve ikram düzeni kurmak isteyen etkinlik.',
    eventStartsAt: '2099-05-03T10:00:00.000Z',
    eventEndsAt: '2099-05-03T12:00:00.000Z',
    venueName: 'Salon',
    addressText: 'Muratpaşa, Antalya',
    provinceName: 'Antalya',
    districtName: 'Muratpaşa',
    estimatedAttendees: 120,
    categorySlug: 'community',
    categoryNameKey: 'community',
    eventAttendanceMode: 'self_present',
  },
  selectedBidPublicId: null,
  winnerSelectedAt: null,
  paymentDueAt: null,
  awardedAt: null,
  cancelledAt: null,
  cancellationReason: null,
  createdByUserId: '00000000-0000-4000-8000-0000000000d1',
  winnerOrganizationName: null,
  paymentObligation: null,
  createdAt: '2099-04-01T10:00:00.000Z',
});

const openAuction: AdminAuction = {
  ...draftAuction,
  publicId: '00000000-0000-4000-8000-0000000000a2',
  eventTitle: 'Açık Etkinlik',
  status: 'open',
  approvalStatus: 'approved',
  closesAt: '2099-05-02T12:00:00.000Z',
  bidSummaryVisible: false,
  bidCount: null,
};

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
    render(<AuctionAdminForm locale="tr" onSaved={vi.fn()} />);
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
      opensAt: '2099-05-02T07:00:00.000Z',
      closesAt: '2099-05-03T07:00:00.000Z',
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
    const existing: AdminAuction = {
      ...openAuction,
      participationLocked: true,
    };
    render(<AuctionAdminForm locale="tr" existing={existing} />);

    fireEvent.click(screen.getByRole('button', { name: t.next }));
    const credits = screen.getByLabelText(creditsLabel);
    expect(credits).toBeDisabled();
    expect(screen.getByText(t.creditsLocked)).toBeInTheDocument();
    expect(updateAuction).not.toHaveBeenCalled();
  });

  it.each(['draft', 'closed', 'payment_defaulted'] as const)(
    'saves a %s correction without replacing locked requirements or participation credits',
    async (status) => {
      const existing: AdminAuction = {
        ...draftAuction,
        status,
        approvalStatus: 'changes_requested',
        approvalReason: 'İşletmeler için açıklamayı netleştirin.',
        participationLocked: true,
        requirementsLocked: true,
        requiredFacilities: { hasInternet: true },
        codeHolderBenefits: [{ title: 'Çay ikramı', description: 'Her katılımcıya bir çay.' }],
        opensAt: status === 'draft' ? '2099-05-01T10:00:17.123Z' : '2025-05-01T10:00:17.123Z',
        closesAt: status === 'draft' ? '2099-05-02T10:00:19.456Z' : '2025-05-02T10:00:19.456Z',
      };
      const onSaved = vi.fn();
      vi.mocked(updateAuction).mockResolvedValue(existing);
      render(<AuctionAdminForm locale="tr" existing={existing} onSaved={onSaved} />);
      if (status !== 'draft') {
        expect(screen.getByText(hostingReviewCopy.tr.closedCorrection)).toBeInTheDocument();
      }
      expect(screen.getByText(hostingReviewCopy.tr.requirementsLocked)).toBeInTheDocument();
      const description =
        'Katılımcılar için ayrılacak salon ve ikram düzeni açıklığa kavuşturuldu.';
      fireEvent.change(screen.getByLabelText(descriptionLabel), { target: { value: description } });
      fireEvent.click(screen.getByRole('button', { name: t.next }));
      expect(screen.getByLabelText(creditsLabel)).toBeDisabled();
      expect(screen.getByLabelText(capacityLabel)).toBeDisabled();
      fireEvent.click(screen.getByRole('button', { name: t.next }));
      fireEvent.click(screen.getByRole('button', { name: t.next }));
      if (status === 'draft') {
        expect(screen.getByLabelText(t.opensAt)).toBeEnabled();
        expect(screen.getByLabelText(t.closesAt)).toBeEnabled();
      } else {
        expect(screen.getByLabelText(t.opensAt)).toBeDisabled();
        expect(screen.getByLabelText(t.closesAt)).toBeDisabled();
      }
      fireEvent.click(screen.getByRole('button', { name: t.save }));
      await waitFor(() => expect(onSaved).toHaveBeenCalledWith(existing.publicId));
      const [publicId, payload] = vi.mocked(updateAuction).mock.calls[0]!;
      expect(publicId).toBe(existing.publicId);
      // JSON is what the API receives: omit locked values instead of rounding timestamps.
      const sent = JSON.parse(JSON.stringify(payload));
      expect(sent).toMatchObject({ organizationDescription: description });
      expect(sent).not.toHaveProperty('requiredParticipationCredits');
      for (const key of [
        'scope',
        'minimumCapacity',
        'requiredFacilities',
        'requiredAmenitySlugs',
        'codeHolderBenefits',
        'paymentWindowHours',
      ]) {
        expect(sent).not.toHaveProperty(key);
      }
      if (status !== 'draft') {
        expect(sent).not.toHaveProperty('opensAt');
        expect(sent).not.toHaveProperty('closesAt');
      }
    },
  );
});
