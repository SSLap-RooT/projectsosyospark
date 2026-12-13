import type { ReactNode } from 'react';
import type { Story } from '@sosyospark/contracts';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRequestCache } from '../auth/client-request-cache';
import { getMessages } from '../locale';
import { StoryPage } from './story-page';

vi.mock('next/link', () => ({
  default: ({ href, children, ...props }: { href: string; children: ReactNode }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const messages = getMessages('tr');
const items: Story[] = [1, 2, 3, 4].map((number) => ({
  publicId: `00000000-0000-4000-8000-00000000000${number}`,
  author: {
    userId: '00000000-0000-4000-8000-000000000010',
    username: 'ada',
    displayName: 'Ada',
    avatarKey: null,
  },
  visibility: 'public',
  text: null,
  media: {
    id: '00000000-0000-4000-8000-000000000020',
    mimeType: 'video/mp4',
    width: 720,
    height: 1280,
    sizeBytes: 1200,
    url: `/api/v1/stories/item-${number}/media/video`,
  },
  viewerCount: 0,
  viewedByViewer: true,
  viewerCanDelete: false,
  likeCount: 0,
  likedByViewer: false,
  savedByViewer: false,
  createdAt: '2026-10-16T00:00:00.000Z',
  expiresAt: '2099-10-17T00:00:00.000Z',
}));

beforeEach(() => {
  clearRequestCache();
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  clearRequestCache();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('story session playback', () => {
  it('plays archived videos without offering expired mutations', async () => {
    const archived = { ...items[0]!, expiresAt: '2020-01-01T00:00:00.000Z' };
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(new Response(JSON.stringify({ story: archived, items: [archived] }))),
    );
    const { container } = render(<StoryPage publicId={archived.publicId} backHref="/" />);
    await waitFor(() =>
      expect(container.querySelector('video')).toHaveAttribute('src', archived.media.url),
    );
    expect(screen.queryByRole('button', { name: messages.feed.storyLike })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: messages.feed.storySave })).not.toBeInTheDocument();
  });
  it('preloads only the next video and switches immediately without fetching the session again', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ story: items[0], items })));
    vi.stubGlobal('fetch', fetchMock);
    const { container } = render(<StoryPage publicId={items[0]!.publicId} backHref="/tr/feed" />);
    // The visible video commits before the effect that preloads its successor.
    await waitFor(() => {
      expect(container.querySelector('video')).toHaveAttribute('src', items[0]!.media.url);
      expect(HTMLMediaElement.prototype.load).toHaveBeenCalledTimes(1);
    });
    fireEvent.click(screen.getByRole('button', { name: messages.feed.storyNext }));
    expect(container.querySelector('video')).toHaveAttribute('src', items[1]!.media.url);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // Release the old preload, then warm the new immediate successor only.
    expect(HTMLMediaElement.prototype.load).toHaveBeenCalledTimes(3);
  });

  it('does not reload the next video when only the current story like count changes', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ story: items[0], items })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ likeCount: 1, liked: true })));
    vi.stubGlobal('fetch', fetchMock);
    render(<StoryPage publicId={items[0]!.publicId} backHref="/tr/feed" />);
    fireEvent.click(await screen.findByRole('button', { name: messages.feed.storyLike }));
    await screen.findByRole('button', { name: messages.feed.storyUnlike });
    expect(HTMLMediaElement.prototype.load).toHaveBeenCalledTimes(1);
  });
});
