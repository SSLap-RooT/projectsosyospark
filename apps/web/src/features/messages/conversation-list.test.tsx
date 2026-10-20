import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DmConversation } from '@sosyospark/contracts';
import { ConversationList } from './conversation-list';
import { fetchConversationPage } from './dm-api';

vi.mock('./dm-api', () => ({ fetchConversationPage: vi.fn() }));
class Stream extends EventTarget {
  static current: Stream;
  close = vi.fn();
  constructor() {
    super();
    Stream.current = this;
  }
}
const row = (n: number): DmConversation => ({
  publicId: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  peer: {
    username: `friend${n}`,
    displayName: `Arkadaş ${n}`,
    avatar: { kind: 'placeholder', initials: 'A', avatarKey: null, avatarUrl: null },
  },
  lastMessageAt: null,
  lastMessagePreview: null,
  unreadCount: n === 1 ? 3 : 0,
  canSend: true,
  cannotSendReason: null,
  createdAt: '2026-01-01T00:00:00.000Z',
});
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('EventSource', Stream);
});
afterEach(() => vi.unstubAllGlobals());

describe('conversation list', () => {
  it('loads additional conversations without duplicates, searches and selects a conversation', async () => {
    vi.mocked(fetchConversationPage).mockImplementation(async (cursor) =>
      cursor
        ? { conversations: [row(2), row(3)], nextCursor: null }
        : { conversations: [row(1), row(2)], nextCursor: 'page2' },
    );
    const select = vi.fn();
    render(<ConversationList locale="tr" onSelect={select} />);
    await screen.findByText('Arkadaş 1');
    fireEvent.click(screen.getByRole('button', { name: 'Daha fazla sohbet' }));
    await screen.findByText('Arkadaş 3');
    expect(screen.getAllByRole('link')).toHaveLength(3);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'friend3' } });
    expect(screen.getAllByRole('link')).toHaveLength(1);
    fireEvent.click(screen.getByRole('link'));
    expect(select).toHaveBeenCalledWith(row(3));
  });

  it('refreshes every previously loaded page and updates unread counts after realtime events', async () => {
    let updated = false;
    vi.mocked(fetchConversationPage).mockImplementation(async (cursor) =>
      cursor
        ? { conversations: [row(2)], nextCursor: null }
        : { conversations: [{ ...row(1), unreadCount: updated ? 0 : 3 }], nextCursor: 'page2' },
    );
    const view = render(<ConversationList locale="tr" />);
    await screen.findByText('Arkadaş 1');
    fireEvent.click(screen.getByRole('button', { name: 'Daha fazla sohbet' }));
    await screen.findByText('Arkadaş 2');
    updated = true;
    act(() => Stream.current.dispatchEvent(new Event('unread_count.updated')));
    await waitFor(() => expect(fetchConversationPage).toHaveBeenCalledTimes(4));
    expect(screen.getByText('Arkadaş 2')).toBeInTheDocument();
    await waitFor(() => expect(view.container.querySelector('.messenger-count')).toBeNull());
  });

  it('recovers from a failed request and closes its stream on unmount', async () => {
    vi.mocked(fetchConversationPage)
      .mockRejectedValueOnce(new Error('Offline'))
      .mockResolvedValue({ conversations: [row(1)], nextCursor: null });
    const view = render(<ConversationList locale="tr" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Yeniden dene' }));
    await screen.findByText('Arkadaş 1');
    view.unmount();
    expect(Stream.current.close).toHaveBeenCalledOnce();
  });
});
