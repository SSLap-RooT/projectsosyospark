import { eventHostingRoundSchema, type Event } from '@sosyospark/contracts';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hostingRound } from './admin-hosting.test-fixtures';
import { EventHostingRoundSetup } from './event-hosting-pages';
import {
  HostingReviewActions,
  HostingReviewStatus,
  HostingSubmissionInfo,
  hostingReasonCopy,
  hostingReviewCopy,
  useSubmissionClock,
} from './hosting-review';

const network = vi.fn<typeof fetch>();
const t = hostingReviewCopy.tr;
const round = eventHostingRoundSchema.strip().parse({
  ...hostingRound,
  status: 'open',
  opensAt: '2026-10-07T10:00:00.000Z',
  closesAt: '2026-10-07T11:00:00.000Z',
});
const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

beforeEach(() => {
  network.mockReset();
  vi.stubGlobal('fetch', network);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('offer process review', () => {
  it.each(['changes_requested', 'rejected'] as const)(
    'shows the administrator reason when the decision is %s',
    (approvalStatus) => {
      render(
        <HostingReviewStatus
          locale="tr"
          round={{ ...round, approvalStatus, approvalReason: 'Mekânın kapasitesini açıklayın.' }}
        />,
      );
      expect(screen.getByText(t[approvalStatus])).toBeVisible();
      expect(screen.getByText(/Mekânın kapasitesini açıklayın/)).toBeVisible();
      expect(screen.getByText(/Karar gerekçesi/)).toBeVisible();
    },
  );

  it.each([
    ['request-changes', 'changes_requested', t.correct],
    ['reject', 'rejected', t.reject],
  ] as const)('requires a reason and sends it trimmed for %s', async (decision, status, label) => {
    const onReviewed = vi.fn();
    network.mockResolvedValue(response({ round: { ...round, approvalStatus: status } }));
    render(
      <HostingReviewActions
        locale="tr"
        round={{ ...round, approvalStatus: 'pending_approval' }}
        onReviewed={onReviewed}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: t.reason }), {
      target: { value: '   ' },
    });
    fireEvent.click(screen.getByRole('button', { name: label }));
    expect(screen.getByRole('alert')).toHaveTextContent(t.required);
    expect(network).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole('textbox', { name: t.reason }), {
      target: { value: '  Mekânın kapasitesini açıklayın.  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: label }));
    await waitFor(() => expect(onReviewed).toHaveBeenCalledOnce());
    const [url, init] = network.mock.calls[0]!;
    expect(url).toBe(`/api/v1/admin/event-hosting/rounds/${round.publicId}/review`);
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      decision,
      reason: 'Mekânın kapasitesini açıklayın.',
    });
    expect(screen.getByRole('textbox', { name: t.reason })).toHaveValue('');
  });

  it('keeps the reason available when the server rejects a review', async () => {
    const onReviewed = vi.fn();
    network.mockResolvedValue(
      response(
        { code: 'FORBIDDEN', message: 'Bu karar için yetkiniz yok.', requestId: 'review' },
        403,
      ),
    );
    render(
      <HostingReviewActions
        locale="tr"
        round={{ ...round, approvalStatus: 'pending_approval' }}
        onReviewed={onReviewed}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: t.reason }), {
      target: { value: 'Kapasite eksik.' },
    });
    fireEvent.click(screen.getByRole('button', { name: t.correct }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bu karar için yetkiniz yok.');
    expect(screen.getByRole('textbox', { name: t.reason })).toHaveValue('Kapasite eksik.');
    expect(onReviewed).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: t.correct })).toBeEnabled();
  });
});

describe('live submission window', () => {
  const rounds = [round];
  function Submission({ refresh }: { refresh: () => Promise<unknown> }) {
    const now = useSubmissionClock(rounds, refresh);
    return <HostingSubmissionInfo locale="tr" round={round} now={now} />;
  }

  it('updates the visible reason at both boundaries and refreshes server approval on focus', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-07T09:59:59.000Z'));
    const refresh = vi.fn().mockResolvedValue(undefined);
    const view = render(<Submission refresh={refresh} />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      hostingReasonCopy.tr.EVENT_HOSTING_WINDOW_NOT_STARTED!,
    );
    expect(screen.getByText(t.opens)).toBeVisible();
    expect(screen.getByText(t.closes)).toBeVisible();
    expect(screen.getAllByText(/UTC\+3/)).toHaveLength(2);

    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(refresh).toHaveBeenCalledTimes(1);
    await act(async () => fireEvent.focus(window));
    expect(refresh).toHaveBeenCalledTimes(2);

    vi.setSystemTime(new Date('2026-10-07T10:59:59.000Z'));
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(screen.getByRole('alert')).toHaveTextContent(
      hostingReasonCopy.tr.EVENT_HOSTING_WINDOW_ENDED!,
    );
    expect(refresh).toHaveBeenCalledTimes(3);
    view.unmount();
    await act(async () => {
      fireEvent.focus(window);
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it.each([
    ['pending_approval', 'approved', 'EVENT_HOSTING_EVENT_NOT_PUBLISHED'],
    ['published', 'pending_approval', 'EVENT_HOSTING_APPROVAL_REQUIRED'],
    ['published', 'changes_requested', 'EVENT_HOSTING_CHANGES_REQUESTED'],
    ['published', 'rejected', 'EVENT_HOSTING_REJECTED'],
  ] as const)(
    'explains publication %s and process approval %s independently',
    (eventStatus, approvalStatus, code) => {
      render(
        <HostingSubmissionInfo
          locale="tr"
          round={{ ...round, eventStatus, approvalStatus }}
          now={new Date('2026-10-07T10:30:00.000Z').getTime()}
        />,
      );
      expect(screen.getByRole('alert')).toHaveTextContent(hostingReasonCopy.tr[code]!);
    },
  );
});

describe('organizer correction and separate approval', () => {
  const event = {
    publicId: hostingRound.eventPublicId,
    hostingMode: 'hosting_offers',
    status: 'published',
    capacity: hostingRound.minimumCapacity,
    organizer: { type: 'group', groupSlug: 'mahalle-kitap' },
  } as Event;
  const suggestion = {
    recommendation: {
      registeredParticipantCount: 0,
      participantCountLabel: 'Kayıtlı katılımcı',
      recommendedMode: 'hosting_offers',
      selectableModes: ['hosting_offers'],
    },
  };

  it.each(['draft', 'closed', 'payment_defaulted'] as const)(
    'saves a corrected %s process and resubmits without changing committed requirements',
    async (status) => {
      vi.setSystemTime(new Date('2026-10-07T09:00:00.000Z'));
      let current = {
        ...hostingRound,
        status,
        approvalStatus: 'changes_requested' as 'changes_requested' | 'pending_approval',
        approvalReason: 'Teklif sürecini gözden geçirin.',
        requirementsLocked: true,
        opensAt: '2026-10-06T10:00:27.123Z',
        closesAt: status === 'draft' ? '2026-10-08T10:00:42.456Z' : '2026-10-07T08:00:42.456Z',
        requiredFacilities: { hasInternet: true as const, serviceType: 'WAITER_SERVICE' as const },
      };
      network.mockImplementation(async (input, init) => {
        const path = String(input);
        if (path.includes('/managed-rounds')) return response({ rounds: [current] });
        if (path.endsWith('/recommendation')) return response(suggestion);
        if (init?.method === 'PATCH') {
          current = { ...current, ...JSON.parse(String(init.body)) };
          return response({ round: eventHostingRoundSchema.strip().parse(current) });
        }
        if (path.endsWith('/resubmit')) {
          current = { ...current, approvalStatus: 'pending_approval' };
          return response({ round: eventHostingRoundSchema.strip().parse(current) });
        }
        throw new Error('Unexpected request: ' + path);
      });
      const view = render(<EventHostingRoundSetup locale="tr" event={event} />);
      fireEvent.click(await screen.findByRole('button', { name: t.edit }));
      const opening = screen.getByLabelText(t.opens);
      const closing = screen.getByLabelText(t.closes);
      expect(screen.getByRole('spinbutton', { name: 'Gerekli kapasite' })).toBeDisabled();
      const internet = view.container.querySelector('input[name="hasInternet"]');
      expect(internet).toBeChecked();
      expect(internet).toBeDisabled();
      const originalOpening = current.opensAt;
      const originalClosing = current.closesAt;
      if (status === 'draft') {
        expect(opening).toBeEnabled();
        expect(closing).toBeEnabled();
        fireEvent.change(closing, { target: { value: '2026-10-08T15:30' } });
      } else {
        expect(opening).toBeDisabled();
        expect(closing).toBeDisabled();
        expect(screen.getByText(t.closedCorrection)).toBeVisible();
      }
      fireEvent.click(screen.getByRole('button', { name: t.save }));
      await screen.findByRole('button', { name: t.edit });
      const update = network.mock.calls.find(([, init]) => init?.method === 'PATCH');
      expect(update).toBeDefined();
      const body = JSON.parse(String(update?.[1]?.body));
      expect(body.minimumCapacity).toBe(hostingRound.minimumCapacity);
      expect(body.requiredFacilities).toEqual({ hasInternet: true, serviceType: 'WAITER_SERVICE' });
      expect(body).not.toHaveProperty('minimumRegistrationCount');
      if (status === 'draft') {
        expect(body.closesAt).toBe('2026-10-08T12:30:00.000Z');
      } else {
        expect(body.opensAt).toBe(originalOpening);
        expect(body.closesAt).toBe(originalClosing);
      }
      expect(network.mock.calls.some(([path]) => String(path).endsWith('/resubmit'))).toBe(false);
      fireEvent.click(screen.getByRole('button', { name: t.resubmit }));
      await waitFor(() => expect(screen.getByText(t.pending_approval)).toBeVisible());
      expect(
        network.mock.calls.filter(([path]) => String(path).endsWith('/resubmit')),
      ).toHaveLength(1);
      expect(screen.queryByRole('button', { name: t.resubmit })).not.toBeInTheDocument();
      if (status === 'draft')
        expect(screen.getByRole('button', { name: 'Tekliflere aç' })).toBeDisabled();
      else expect(screen.queryByRole('button', { name: 'Tekliflere aç' })).not.toBeInTheDocument();
    },
  );

  it.each([
    ['published', 'pending_approval', false],
    ['pending_approval', 'approved', false],
    ['published', 'approved', true],
  ] as const)(
    'requires event %s and process %s approval before opening',
    async (eventStatus, approvalStatus, enabled) => {
      network.mockImplementation(async (path) =>
        String(path).includes('/managed-rounds')
          ? response({ rounds: [{ ...hostingRound, status: 'draft', approvalStatus }] })
          : response(suggestion),
      );
      render(<EventHostingRoundSetup locale="tr" event={{ ...event, status: eventStatus }} />);
      const open = await screen.findByRole('button', { name: 'Tekliflere aç' });
      if (enabled) expect(open).toBeEnabled();
      else expect(open).toBeDisabled();
      expect(network.mock.calls.every(([, init]) => !init?.method || init.method === 'GET')).toBe(
        true,
      );
    },
  );
});
