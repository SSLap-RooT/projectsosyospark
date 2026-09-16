import type { ComponentProps } from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Event } from '@sosyospark/contracts';
import { fetchClientSession } from '../auth/client-session';
import { fetchConversations } from '../messages/dm-api';
import { EventChatSection, isScanSessionActive } from './events-pages';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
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
    vi.mocked(fetchClientSession).mockResolvedValue(ownerSession as Awaited<ReturnType<typeof fetchClientSession>>);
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
      <EventChatSection event={{ ...event, viewerCanEdit: true } as Event} slug={event.slug} locale="en" />,
    );

    await vi.waitFor(() => expect(fetchClientSession).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('heading', { name: 'Participant Chats' })).not.toBeInTheDocument();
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
    expect(isScanSessionActive(session as Parameters<typeof isScanSessionActive>[0], 'test-event')).toBe(false);
  });

  it('accepts a valid session through the inclusive closing boundary', () => {
    vi.setSystemTime(new Date('2026-09-16T10:05:00.000Z'));
    expect(isScanSessionActive(valid, 'test-event')).toBe(true);
    vi.setSystemTime(new Date('2026-09-16T10:05:00.001Z'));
    expect(isScanSessionActive(valid, 'test-event')).toBe(false);
  });
});