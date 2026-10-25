import type { ComponentProps } from 'react';
import type { Event, Group } from '@sosyospark/contracts';
import { render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchRailAds } from '../ads/ads-placement-api';
import { clearRequestCache } from '../auth/client-request-cache';
import { fetchEvents } from '../events/events-api';
import { fetchGroups } from '../groups/groups-api';
import { getMessages } from '../locale';
import { RightRail } from './right-rail';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: ComponentProps<'a'>) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('../events/events-api', () => ({ fetchEvents: vi.fn() }));
vi.mock('../groups/groups-api', () => ({ fetchGroups: vi.fn() }));
vi.mock('../ads/ads-placement-api', () => ({ fetchRailAds: vi.fn() }));
vi.mock('../recommendations/recommendation-rail', () => ({ RecommendationRail: () => null }));

const messages = getMessages('tr');
const activeEvents = Array.from({ length: 6 }, (_, index) => ({
  publicId: `active-${index}`,
  slug: `active-${index}`,
  title: `Aktif buluşma ${index + 1}`,
  startsAt: '2026-10-24T09:00:00.000Z',
  venueName: 'Kent parkı',
})) as Event[];

beforeEach(() => {
  vi.resetAllMocks();
  clearRequestCache();
  vi.mocked(fetchEvents).mockResolvedValue({ events: [], nextCursor: null });
  vi.mocked(fetchGroups).mockResolvedValue({ groups: [], nextCursor: null });
  vi.mocked(fetchRailAds).mockResolvedValue([]);
});

describe('RightRail active events', () => {
  it('places up to five active events below upcoming events with a filtered view-all link', async () => {
    vi.mocked(fetchEvents).mockImplementation(async (query) => ({
      events:
        query?.timing === 'active'
          ? activeEvents
          : [{ ...activeEvents[0], publicId: 'future', title: 'Yarın buluşalım' } as Event],
      nextCursor: null,
    }));
    const { container } = render(<RightRail messages={messages} locale="tr" />);
    const active = screen.getByRole('region', { name: messages.activeEventsTitle });
    await within(active).findByText('Aktif buluşma 1');
    expect(within(active).getAllByRole('listitem')).toHaveLength(5);
    expect(within(active).queryByText('Aktif buluşma 6')).not.toBeInTheDocument();
    expect(within(active).getByRole('link', { name: messages.shell.viewAll })).toHaveAttribute(
      'href',
      '/etkinlikler?timing=active',
    );
    expect(within(active).getByRole('link', { name: /Aktif buluşma 1/ })).toHaveAttribute(
      'href',
      '/etkinlikler/active-0',
    );
    expect(container.querySelector('#rail-events')?.closest('section')?.nextElementSibling).toBe(
      active,
    );
    expect(fetchEvents).toHaveBeenCalledWith({ limit: 3, timing: 'upcoming', recommended: true });
    expect(fetchEvents).toHaveBeenCalledWith({ limit: 5, timing: 'active', recommended: true });
  });

  it.each(['tr', 'en', 'de'] as const)(
    'shows the localized empty state and view-all link for %s',
    async (locale) => {
      const localized = getMessages(locale);
      render(<RightRail messages={localized} locale={locale} />);
      const active = screen.getByRole('region', { name: localized.activeEventsTitle });
      expect(
        await within(active).findByText(localized.shell.activeEventsEmpty),
      ).toBeInTheDocument();
      expect(
        within(active).getByRole('link', { name: localized.shell.viewAll }).getAttribute('href'),
      ).toContain('?timing=active');
    },
  );

  it('settles a failed active request without hiding upcoming events', async () => {
    vi.mocked(fetchEvents).mockImplementation(async (query) => {
      if (query?.timing === 'active') throw new Error('unavailable');
      return { events: [activeEvents[0] as Event], nextCursor: null };
    });
    render(<RightRail messages={messages} locale="tr" />);
    const active = screen.getByRole('region', { name: messages.activeEventsTitle });
    expect(await within(active).findByText(messages.shell.activeEventsEmpty)).toBeInTheDocument();
    await within(screen.getByRole('region', { name: messages.upcomingEventsTitle })).findByText(
      'Aktif buluşma 1',
    );
  });

  it('keeps a loading skeleton until the active request resolves', async () => {
    let complete: (value: Awaited<ReturnType<typeof fetchEvents>>) => void = () => undefined;
    vi.mocked(fetchEvents).mockImplementation((query) =>
      query?.timing === 'active'
        ? new Promise((resolve) => {
            complete = resolve;
          })
        : Promise.resolve({ events: [], nextCursor: null }),
    );
    render(<RightRail messages={messages} locale="tr" />);
    const active = screen.getByRole('region', { name: messages.activeEventsTitle });
    expect(active.querySelector('.rail-skeletons')).toBeInTheDocument();
    expect(within(active).queryByText(messages.shell.activeEventsEmpty)).not.toBeInTheDocument();
    complete({ events: [], nextCursor: null });
    await waitFor(() => expect(active.querySelector('.rail-skeletons')).not.toBeInTheDocument());
  });
});

describe('RightRail group avatars', () => {
  it('shows the real group avatar and retains a fallback when no image exists', async () => {
    vi.mocked(fetchGroups).mockResolvedValue({
      groups: [
        {
          publicId: 'photo',
          slug: 'fotografli-grup',
          name: 'Fotoğraflı Grup',
          avatarUrl: '/api/v1/groups/fotografli-grup/avatar',
          memberCount: 12,
        },
        {
          publicId: 'fallback',
          slug: 'yerel-grup',
          name: 'Yerel Grup',
          avatarUrl: null,
          memberCount: 4,
        },
      ] as Group[],
      nextCursor: null,
    });
    render(<RightRail messages={messages} locale="tr" />);
    const groups = screen.getByRole('region', { name: messages.suggestedGroupsTitle });
    const image = await within(groups).findByRole('img', { name: 'Fotoğraflı Grup' });
    expect(image).toHaveAttribute('src', '/api/v1/groups/fotografli-grup/avatar');
    const fallback = within(groups).getByRole('link', { name: /Yerel Grup/ });
    expect(within(fallback).getByText('YG')).toBeInTheDocument();
    expect(within(fallback).queryByRole('img')).not.toBeInTheDocument();
  });
});
