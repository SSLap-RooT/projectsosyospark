import type { ComponentProps } from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Event } from '@sosyospark/contracts';
import { fetchClientSession } from '../auth/client-session';
import { fetchConversations } from '../messages/dm-api';
import type * as EventsApi from './events-api';
import { fetchEvent, fetchEventParticipants, fetchEventPosts } from './events-api';
import { EventChatSection, EventDetailPage, isScanSessionActive } from './events-pages';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock('../auth/client-session', () => ({ fetchClientSession: vi.fn() }));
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
    vi.mocked(fetchConversations).mockResolvedValue({ conversations: [], nextCursor: null });

    render(<EventChatSection event={event} slug={event.slug} locale="en" />);

    expect(await screen.findByRole('heading', { name: 'Participant Chats' })).toBeInTheDocument();
  });

  it('does not grant owner chat access to an editing-authorized nonowner', async () => {
    vi.setSystemTime(new Date('2026-09-16T12:00:00.000Z'));
    vi.mocked(fetchClientSession).mockResolvedValue({
      authenticated: true,
      user: { profile: { username: 'regional-admin' } },
    } as Awaited<ReturnType<typeof fetchClientSession>>);
    vi.mocked(fetchConversations).mockResolvedValue({ conversations: [], nextCursor: null });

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
  it('shows participant and ticket verification directly to an authorized group organizer', async () => {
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
      viewerCanEdit: true,
      viewerCanSubmit: false,
      viewerCanJoin: false,
      viewerCanCancelParticipation: false,
      viewerCanManageParticipants: true,
      viewerCanCheckIn: true,
      joinCta: 'unavailable',
      friendsAttendingCount: 0,
    } as Event);
    vi.mocked(fetchEventParticipants).mockResolvedValue([]);
    vi.mocked(fetchEventPosts).mockResolvedValue({ posts: [], nextCursor: null });
    vi.mocked(fetchClientSession).mockResolvedValue({ authenticated: false });

    render(<EventDetailPage locale="tr" slug="test-event" />);

    expect(await screen.findByRole('link', { name: 'Katılımcılar' })).toHaveAttribute(
      'href',
      '/etkinlikler/test-event/yonet',
    );
    expect(screen.getByRole('link', { name: 'Bilet doğrula' })).toHaveAttribute(
      'href',
      '/etkinlikler/test-event/check-in',
    );
  });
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
