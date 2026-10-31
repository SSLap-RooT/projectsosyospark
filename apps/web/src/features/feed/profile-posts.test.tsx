import type { FeedResponse, Post } from '@sosyospark/contracts';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { deletePost, fetchProfilePosts } from './feed-api';
import { ProfilePosts } from './profile-posts';

vi.mock('./feed-api', () => ({ fetchProfilePosts: vi.fn(), deletePost: vi.fn() }));
vi.mock('./post-card', () => ({
  PostCard: ({ post, onDeleted }: { post: Post; onDeleted: (id: string) => void }) => (
    <article>
      {post.body}
      <button onClick={() => onDeleted(post.publicId)}>Delete {post.body}</button>
    </article>
  ),
}));
const messages = getMessages('en');
const props = {
  messages,
  locale: 'en' as const,
  emptyTitle: 'No posts',
  emptyDescription: 'No posts yet',
};
// Card presentation and DTO validation have their own tests; these tests exercise list ownership/state.
const post = (publicId: string, body: string) => ({ publicId, body }) as Post;
const page = (posts: Post[], nextCursor: string | null = null): FeedResponse => ({
  posts,
  nextCursor,
});
beforeEach(() => vi.resetAllMocks());

describe('profile timeline data', () => {
  it('renders returned personal, event and group posts without an empty-state replacement', async () => {
    vi.mocked(fetchProfilePosts).mockResolvedValue(
      page([post('a', 'Personal post'), post('b', 'Event post'), post('c', 'Group post')]),
    );
    render(<ProfilePosts {...props} username="ada" />);
    expect(await screen.findByText('Group post')).toBeInTheDocument();
    expect(screen.getByText('Personal post')).toBeInTheDocument();
    expect(screen.getByText('Event post')).toBeInTheDocument();
    expect(screen.queryByText('No posts')).not.toBeInTheDocument();
  });

  it('does not replace a newly opened profile with the previous delayed response', async () => {
    let finish!: (value: FeedResponse) => void;
    vi.mocked(fetchProfilePosts).mockImplementation((username) =>
      username === 'ada'
        ? new Promise((resolve) => {
            finish = resolve;
          })
        : Promise.resolve(page([post('b', 'Bea post')])),
    );
    const view = render(<ProfilePosts {...props} username="ada" />);
    view.rerender(<ProfilePosts {...props} username="bea" />);
    expect(await screen.findByText('Bea post')).toBeInTheDocument();
    await act(async () => finish(page([post('a', 'Ada post')])));
    expect(screen.getByText('Bea post')).toBeInTheDocument();
    expect(screen.queryByText('Ada post')).not.toBeInTheDocument();
  });

  it('keeps existing posts when loading more fails and retries without duplicates', async () => {
    vi.mocked(fetchProfilePosts)
      .mockResolvedValueOnce(page([post('a', 'First post')], 'next'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(page([post('a', 'First post'), post('b', 'Second post')]));
    const user = userEvent.setup();
    render(<ProfilePosts {...props} username="ada" />);
    await screen.findByText('First post');
    await user.click(screen.getByRole('button', { name: messages.feed.loadMore }));
    expect(await screen.findByText(messages.feed.loadError)).toBeInTheDocument();
    expect(screen.getByText('First post')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: messages.feed.loadMore }));
    expect(await screen.findByText('Second post')).toBeInTheDocument();
    expect(screen.getAllByText('First post')).toHaveLength(1);
    expect(fetchProfilePosts).toHaveBeenLastCalledWith('ada', 'next');
  });

  it('does not pretend a post was deleted when the server rejects deletion', async () => {
    vi.mocked(fetchProfilePosts).mockResolvedValue(page([post('a', 'Retained post')]));
    vi.mocked(deletePost).mockRejectedValue(new Error('forbidden'));
    const user = userEvent.setup();
    render(<ProfilePosts {...props} username="ada" />);
    await screen.findByText('Retained post');
    await user.click(screen.getByRole('button', { name: 'Delete Retained post' }));
    expect(await screen.findByText(messages.feed.loadError)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Retained post')).toBeInTheDocument());
  });
});
