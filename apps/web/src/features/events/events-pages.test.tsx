import type { ComponentProps } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Event, EventParticipant } from '@sosyospark/contracts';
import { fetchClientSession } from '../auth/client-session';
import { fetchConversations } from '../messages/dm-api';
import type * as EventsApi from './events-api';
import {
  confirmAttendance,
  fetchCalendarAgenda,
  fetchDiscoverCalendar,
  fetchEvent,
  fetchEventCategories,
  fetchEventParticipants,
  fetchEventPosts,
  fetchEvents,
} from './events-api';
import {
  EventChatSection,
  EventDetailPage,
  EventManagePage,
  EventsListPage,
  isScanSessionActive,
} from './events-pages';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('../auth/client-session', () => ({ fetchClientSession: vi.fn() }));
vi.mock('../recommendations/recommendation-rail', () => ({ RecommendationRail: () => null }));
vi.mock('../saved/bookmark-button', () => ({ BookmarkButton: () => null }));
vi.mock('../messages/dm-api', () => ({
  fetchConversations: vi.fn(),
  fetchMessages: vi.fn(),
  markConversationRead: vi.fn(),
  openEventConversation: vi.fn(),
  sendMessage: vi.fn(),
}));
vi.mock('./events-api', async (importOriginal) => ({
  ...(await importOriginal<typeof EventsApi>()),
  fetchEvent: vi.fn(),
  fetchEventParticipants: vi.fn(),
  fetchEventPosts: vi.fn(),
  fetchEventCategories: vi.fn(),
  fetchDiscoverCalendar: vi.fn(),
  fetchCalendarAgenda: vi.fn(),
  fetchEvents: vi.fn(),
  confirmAttendance: vi.fn(),
}));

const event = {
  publicId: '00000000-0000-4000-8000-000000000001',
  slug: 'test-event',
  title: 'Test Event',
  endsAt: '2026-09-16T12:00:00.000Z',
  organizer: { type: 'user', username: 'owner' },
  viewerCanEdit: false,
  viewerParticipation: null,
} as Event;

const ownerSession = {
  authenticated: true as const,
  user: { profile: { username: 'owner' } },
};

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('EventChatSection ownership', () => {
  it('keeps the ended-event organizer in the owner view', async () => {
    vi.setSystemTime(new Date('2026-09-16T12:00:00.000Z'));
    vi.mocked(fetchClientSession).mockResolvedValue(
      ownerSession as Awaited<ReturnType<typeof fetchClientSession>>,
    );
    vi.mocked(fetchConversations).mockResolvedValue([]);

    render(<EventChatSection event={event} slug={event.slug} locale="en" />);

    expect(await screen.findByRole('heading', { name: 'Participant Chats' })).toBeInTheDocument();
  });

  it('does not grant owner chat access to an editing-authorized nonowner', async () => {
    vi.setSystemTime(new Date('2026-09-16T12:00:00.000Z'));
    vi.mocked(fetchClientSession).mockResolvedValue({
      authenticated: true,
      user: { profile: { username: 'regional-admin' } },
    } as Awaited<ReturnType<typeof fetchClientSession>>);
    vi.mocked(fetchConversations).mockResolvedValue([]);

    const { container } = render(
      <EventChatSection
        event={{ ...event, viewerCanEdit: true } as Event}
        slug={event.slug}
        locale="en"
      />,
    );

    await vi.waitFor(() => expect(fetchClientSession).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('heading', { name: 'Participant Chats' })).not.toBeInTheDocument();
  });
});

describe('EventDetailPage organizer actions', () => {
  it.each([false, true])(
    'preserves organizer access with ended=%s but hides editing after the end',
    async (ended) => {
      vi.setSystemTime(new Date(ended ? '2026-09-17T12:00:00.000Z' : '2026-09-17T11:59:59.999Z'));
      vi.mocked(fetchEvent).mockResolvedValue({
        ...event,
        description: 'Description',
        category: { slug: 'community', nameKey: 'community' },
        organizer: {
          type: 'group',
          displayName: 'Test Group',
          groupSlug: 'test-group',
          username: null,
        },
        scope: 'district',
        eventType: 'scheduled',
        status: 'published',
        hostingMode: 'direct_venue',
        isFree: true,
        provinceId: '00000000-0000-4000-8000-000000000010',
        districtId: '00000000-0000-4000-8000-000000000011',
        provinceName: 'Antalya',
        districtName: 'Muratpaşa',
        provinceSlug: 'antalya',
        districtSlug: 'muratpasa',
        capacity: 20,
        confirmedCount: 0,
        waitlistCount: 0,
        remainingCapacity: 20,
        startsAt: '2026-09-17T10:00:00.000Z',
        endsAt: '2026-09-17T12:00:00.000Z',
        registrationDeadline: '2026-09-17T09:00:00.000Z',
        venueName: 'Test Venue',
        addressText: null,
        mapsUrl: null,
        officialHost: null,
        summary: null,
        agendaText: null,
        participantNotes: null,
        contactName: null,
        contactPhone: null,
        contactEmail: null,
        contactUrl: null,
        publicParticipantList: false,
        coverUrl: null,
        attendanceMode: 'organizer',
        attendanceWindowOpen: false,
        viewerCanMarkPresent: false,
        presentCount: 0,
        verifiedCount: 0,
        rejectionReason: null,
        submittedAt: null,
        publishedAt: null,
        cancelledAt: null,
        cancellationReason: null,
        completedAt: null,
        createdAt: '2026-09-01T10:00:00.000Z',
        viewerAttendance: null,
        viewerCanEdit: !ended,
        viewerCanSubmit: false,
        viewerCanJoin: false,
        viewerCanCancelParticipation: false,
        viewerCanManageParticipants: true,
        viewerCanCheckIn: !ended,
        joinCta: 'unavailable',
        friendsAttendingCount: 0,
      } as Event);
      vi.mocked(fetchEventParticipants).mockResolvedValue([]);
      vi.mocked(fetchEventPosts).mockResolvedValue({ posts: [], nextCursor: null });
      vi.mocked(fetchClientSession).mockResolvedValue({ authenticated: false });

      const detail = render(<EventDetailPage locale="tr" slug="test-event" />);

      expect(await screen.findByRole('link', { name: 'Katılımcılar' })).toHaveAttribute(
        'href',
        '/etkinlikler/test-event/yonet',
      );
      if (ended) {
        expect(screen.queryByRole('link', { name: 'Yönet' })).not.toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Bilet doğrula' })).not.toBeInTheDocument();
        detail.unmount();
        vi.mocked(fetchEventCategories).mockResolvedValue([]);
        const manage = render(<EventManagePage locale="tr" slug="test-event" />);
        expect(await screen.findByRole('link', { name: 'Test Event' })).toBeInTheDocument();
        expect(manage.container.querySelector('form')).toBeNull();
        expect(manage.container.querySelector('input[type="file"]')).toBeNull();
        expect(screen.queryByRole('heading', { name: 'Yönet' })).not.toBeInTheDocument();
      } else {
        expect(screen.getByRole('link', { name: 'Yönet' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Bilet doğrula' })).toHaveAttribute(
          'href',
          '/etkinlikler/test-event/check-in',
        );
      }
    },
  );
});

describe('participant verification access', () => {
  const managedEvent = {
    ...event,
    description: 'Description',
    category: { slug: 'community', nameKey: 'community' },
    organizer: {
      type: 'group',
      displayName: 'Test Group',
      groupSlug: 'test-group',
      username: null,
    },
    scope: 'district',
    eventType: 'scheduled',
    status: 'published',
    hostingMode: 'direct_venue',
    isFree: true,
    capacity: 20,
    confirmedCount: 3,
    waitlistCount: 1,
    remainingCapacity: 17,
    startsAt: '2026-09-16T10:00:00.000Z',
    registrationDeadline: '2026-09-16T09:00:00.000Z',
    publicParticipantList: true,
    attendanceMode: 'organizer',
    attendanceWindowOpen: true,
    viewerCanManageParticipants: true,
    viewerCanCheckIn: false,
    viewerCanMarkPresent: false,
    joinCta: 'unavailable',
    friendsAttendingCount: 0,
  } as Event;
  const participant = (
    id: string,
    attendanceLevel: EventParticipant['attendanceLevel'],
  ): EventParticipant => ({
    publicId: id,
    username: id,
    displayName: id,
    avatarKey: null,
    status: 'confirmed',
    waitlistPosition: null,
    joinedAt: '2026-09-15T10:00:00.000Z',
    checkedInAt: null,
    attendanceLevel,
  });
  const confirmed = [
    participant('pending', 'none'),
    participant('present', 'self_present'),
    participant('verified', 'verified'),
  ];
  const waiting = {
    ...participant('waiting', 'none'),
    status: 'waitlisted',
    waitlistPosition: 1,
  } as EventParticipant;

  beforeEach(() => {
    vi.setSystemTime(new Date('2026-09-16T12:30:00.000Z'));
    Element.prototype.scrollIntoView ??= () => undefined;
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => undefined);
    vi.mocked(fetchEvent).mockResolvedValue(managedEvent);
    vi.mocked(fetchEventParticipants).mockImplementation(async (_slug, waitlist) =>
      waitlist ? [waiting] : confirmed,
    );
    vi.mocked(fetchEventCategories).mockResolvedValue([]);
    vi.mocked(fetchEventPosts).mockResolvedValue({ posts: [], nextCursor: null });
    vi.mocked(fetchClientSession).mockResolvedValue({ authenticated: false });
  });

  afterEach(() => {
    window.history.replaceState({}, '', '/');
  });

  it.each(['user', 'group', 'platform_admin'] as const)(
    'gives the authorized %s organizer direct access with an accurate pending count',
    async (type) => {
      vi.mocked(fetchEvent).mockResolvedValue({
        ...managedEvent,
        organizer: { ...managedEvent.organizer, type },
      });
      render(<EventDetailPage locale="tr" slug="test-event" />);
      expect(
        await screen.findByRole('link', { name: 'Katılımcıları Doğrula (2)' }),
      ).toHaveAttribute('href', '/etkinlikler/test-event/yonet#participant-verification');
      expect(screen.queryByRole('link', { name: 'Yönet' })).not.toBeInTheDocument();
    },
  );

  it('omits the count when only part of the participant list is loaded', async () => {
    vi.mocked(fetchEvent).mockResolvedValue({ ...managedEvent, confirmedCount: 40 });
    render(<EventDetailPage locale="tr" slug="test-event" />);
    expect(await screen.findByRole('link', { name: 'Katılımcıları Doğrula' })).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /Katılımcıları Doğrula \(/ }),
    ).not.toBeInTheDocument();
  });

  it.each([null, { publicId: 'member', status: 'confirmed', waitlistPosition: null }])(
    'hides the shortcut and denies the panel to an unauthorized viewer with participation=%j',
    async (viewerParticipation) => {
      vi.mocked(fetchEvent).mockResolvedValue({
        ...managedEvent,
        viewerCanManageParticipants: false,
        viewerParticipation,
      } as Event);
      const detail = render(<EventDetailPage locale="tr" slug="test-event" />);
      expect(await screen.findByRole('heading', { name: 'Test Event' })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Katılımcıları Doğrula/ })).not.toBeInTheDocument();
      detail.unmount();
      window.history.replaceState({}, '', '/#participant-verification');
      render(<EventManagePage locale="tr" slug="test-event" />);
      expect(
        await screen.findByText('Bu etkinliği yönetme yetkin yok.', {
          selector: '.ss-state__title',
        }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('region', { name: 'Katılımcıları Doğrula' }),
      ).not.toBeInTheDocument();
      expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    },
  );

  it('preserves the closed attendance window in both detail and management', async () => {
    vi.mocked(fetchEvent).mockResolvedValue({ ...managedEvent, attendanceWindowOpen: false });
    const detail = render(<EventDetailPage locale="tr" slug="test-event" />);
    expect(await screen.findByRole('link', { name: 'Katılımcılar' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Katılımcıları Doğrula/ })).not.toBeInTheDocument();
    detail.unmount();
    render(<EventManagePage locale="tr" slug="test-event" />);
    await screen.findByRole('region', { name: 'Katılımcıları Doğrula' });
    expect(screen.queryByRole('button', { name: /Katılımcıları Doğrula/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Katılımı doğrula' })).not.toBeInTheDocument();
  });

  it('focuses the existing panel after asynchronous loading and reuses confirmation with refreshed counts', async () => {
    window.history.replaceState({}, '', '/#participant-verification');
    const { container } = render(<EventManagePage locale="tr" slug="test-event" />);
    const panel = await screen.findByRole('region', { name: 'Katılımcıları Doğrula' });
    // Finding the committed panel does not wait for the focus useEffect.
    await waitFor(() => expect(panel).toHaveFocus());
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    expect(container.querySelectorAll('#participant-verification')).toHaveLength(1);
    expect(within(panel).getAllByRole('button', { name: 'Katılımı doğrula' })).toHaveLength(2);
    const header = within(container.querySelector('header')!);
    const shortcut = header.getByRole('button', { name: 'Katılımcıları Doğrula (2)' });
    vi.mocked(Element.prototype.scrollIntoView).mockClear();
    fireEvent.click(shortcut);
    expect(panel).toHaveFocus();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledOnce();
    vi.mocked(confirmAttendance).mockResolvedValue(managedEvent);
    vi.mocked(fetchEventParticipants).mockImplementation(async (_slug, waitlist) =>
      waitlist
        ? [waiting]
        : confirmed.map((item) =>
            item.publicId === 'pending' ? { ...item, attendanceLevel: 'verified' } : item,
          ),
    );
    fireEvent.click(within(panel).getAllByRole('button', { name: 'Katılımı doğrula' })[0]!);
    expect(confirmAttendance).toHaveBeenCalledExactlyOnceWith('test-event', 'pending');
    expect(
      await header.findByRole('button', { name: 'Katılımcıları Doğrula (1)' }),
    ).toBeInTheDocument();
    expect(within(panel).getAllByRole('button', { name: 'Katılımı doğrula' })).toHaveLength(1);
  });

  it('does not change normal management scrolling but responds to hash navigation', async () => {
    render(<EventManagePage locale="tr" slug="test-event" />);
    const panel = await screen.findByRole('region', { name: 'Katılımcıları Doğrula' });
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
    window.history.replaceState({}, '', '/#participant-verification');
    fireEvent(window, new globalThis.Event('hashchange'));
    await waitFor(() => expect(panel).toHaveFocus());
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledOnce();
  });
});

describe('EventsListPage past calendar agenda', () => {
  it('opens the active-only view and preserves its filter while loading more events', async () => {
    const first = {
      ...event,
      title: 'Aktif etkinlik 1',
      eventType: 'scheduled',
      status: 'published',
      startsAt: '2026-10-24T10:00:00.000Z',
      scope: 'district',
      category: { slug: 'community', nameKey: 'community' },
      capacity: 20,
      remainingCapacity: 20,
    } as Event;
    const second = {
      ...first,
      publicId: 'next-event',
      slug: 'next-event',
      title: 'Aktif etkinlik 2',
    };
    vi.mocked(fetchEventCategories).mockResolvedValue([]);
    vi.mocked(fetchEvents).mockImplementation(async (query) => ({
      events: query?.cursor ? [second] : [first],
      nextCursor: query?.cursor ? null : 'active-next-page',
    }));
    render(<EventsListPage locale="tr" activeOnly />);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Aktif etkinlikler' }),
    ).toBeInTheDocument();
    await screen.findByRole('link', { name: 'Aktif etkinlik 1' });
    expect(fetchEvents).toHaveBeenLastCalledWith({ limit: 20, timing: 'active' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Konum' }), {
      target: { value: 'province' },
    });
    expect(screen.queryByRole('link', { name: 'Aktif etkinlik 1' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Daha fazla yükle' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Konum' }), { target: { value: 'all' } });
    fireEvent.click(screen.getByRole('button', { name: 'Daha fazla yükle' }));
    await screen.findByRole('link', { name: 'Aktif etkinlik 2' });
    expect(screen.getByRole('link', { name: 'Aktif etkinlik 1' })).toBeInTheDocument();
    expect(fetchEvents).toHaveBeenLastCalledWith({
      limit: 20,
      timing: 'active',
      cursor: 'active-next-page',
    });
    expect(screen.queryByRole('button', { name: 'Daha fazla yükle' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Takvim' })).not.toBeInTheDocument();
  });

  it('uses the active empty state instead of the generic published-events empty state', async () => {
    vi.mocked(fetchEventCategories).mockResolvedValue([]);
    vi.mocked(fetchEvents).mockResolvedValue({ events: [], nextCursor: null });
    render(<EventsListPage locale="tr" activeOnly />);
    expect(await screen.findByText('Aktif etkinlik yok.')).toBeInTheDocument();
  });

  it('selects categories and combines participation and location without a scrolling chip row', async () => {
    vi.mocked(fetchEventCategories).mockResolvedValue([
      { slug: 'community', nameKey: 'events.categories.community' },
      { slug: 'volunteering', nameKey: 'events.categories.volunteering' },
    ]);
    vi.mocked(fetchDiscoverCalendar).mockResolvedValue({
      from: '2026-09-01T00:00:00.000Z',
      to: '2026-10-01T00:00:00.000Z',
      items: [],
    });
    vi.mocked(fetchCalendarAgenda).mockResolvedValue({ events: [], nextCursor: null });
    render(<EventsListPage locale="tr" />);
    await screen.findByRole('option', { name: 'Gönüllülük' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Kategori' }), {
      target: { value: 'volunteering' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Katılım' }), {
      target: { value: 'joined' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Konum' }), {
      target: { value: 'province' },
    });
    await waitFor(() =>
      expect(fetchCalendarAgenda).toHaveBeenLastCalledWith(
        expect.objectContaining({ category: 'volunteering', joined: true }),
      ),
    );
    expect(screen.getByRole('combobox', { name: 'Konum' })).toHaveValue('province');
    expect(screen.getByRole('option', { name: 'Ücretli' })).toBeDisabled();
    fireEvent.change(screen.getByRole('combobox', { name: 'Kategori' }), { target: { value: '' } });
    await waitFor(() =>
      expect(fetchCalendarAgenda).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ category: expect.anything() }),
      ),
    );
  });

  it.each(['published', 'completed'] as const)(
    'shows an ended %s event when its day is selected, not an empty agenda',
    async (status) => {
      vi.setSystemTime(new Date('2026-09-21T12:00:00.000Z'));
      const past = {
        ...event,
        status,
        eventType: 'scheduled',
        startsAt: '2026-09-16T10:00:00.000Z',
        scope: 'district',
        category: { slug: 'community', nameKey: 'community' },
        description: 'Past event description',
        capacity: 20,
        confirmedCount: 0,
        remainingCapacity: 20,
        friendsAttendingCount: 0,
      } as Event;
      vi.mocked(fetchEventCategories).mockResolvedValue([]);
      vi.mocked(fetchDiscoverCalendar).mockResolvedValue({
        from: '2026-09-01T00:00:00.000Z',
        to: '2026-10-01T00:00:00.000Z',
        items: [past],
      });
      vi.mocked(fetchCalendarAgenda).mockImplementation(async ({ from }) => ({
        events: new Date(from).getDate() === 16 ? [past] : [],
        nextCursor: null,
      }));
      vi.mocked(fetchEvents).mockResolvedValue({ events: [], nextCursor: null });
      const { container } = render(<EventsListPage locale="tr" />);
      const day = await screen.findByRole('button', { name: /Test Event/ });
      fireEvent.click(day);
      const agenda = within(container.querySelector('.event-cal__agenda') as HTMLElement);
      expect(await agenda.findByRole('link', { name: 'Test Event' })).toHaveAttribute(
        'href',
        '/etkinlikler/test-event',
      );
      expect(agenda.queryByText('Bu günde yayınlanmış etkinlik yok.')).not.toBeInTheDocument();
      expect(fetchEvents).not.toHaveBeenCalled();
      expect(fetchCalendarAgenda).toHaveBeenLastCalledWith({
        limit: 50,
        from: new Date(2026, 8, 16).toISOString(),
        to: new Date(2026, 8, 17).toISOString(),
      });
    },
  );
});

describe('isScanSessionActive', () => {
  const valid = {
    publicId: '00000000-0000-4000-8000-000000000002',
    eventSlug: 'test-event',
    openedAt: '2026-09-16T10:00:00.000Z',
    closesAt: '2026-09-16T10:05:00.000Z',
    closedAt: null,
    officialHostAssignmentPublicId: null,
  };

  it.each([
    ['missing session', null],
    ['missing ID', { ...valid, publicId: '' }],
    ['malformed opening time', { ...valid, openedAt: 'invalid' }],
    ['future session', { ...valid, openedAt: '2026-09-16T10:01:00.000Z' }],
    ['expired session', { ...valid, closesAt: '2026-09-16T09:59:59.999Z' }],
    ['closed session', { ...valid, closedAt: '2026-09-16T09:59:00.000Z' }],
    ['wrong event', { ...valid, eventSlug: 'another-event' }],
    ['zero-duration session', { ...valid, closesAt: valid.openedAt }],
  ])('rejects %s', (_name, session) => {
    vi.setSystemTime(new Date('2026-09-16T10:00:00.000Z'));
    expect(
      isScanSessionActive(session as Parameters<typeof isScanSessionActive>[0], 'test-event'),
    ).toBe(false);
  });

  it('accepts a valid session through the inclusive closing boundary', () => {
    vi.setSystemTime(new Date('2026-09-16T10:05:00.000Z'));
    expect(isScanSessionActive(valid, 'test-event')).toBe(true);
    vi.setSystemTime(new Date('2026-09-16T10:05:00.001Z'));
    expect(isScanSessionActive(valid, 'test-event')).toBe(false);
  });
});
