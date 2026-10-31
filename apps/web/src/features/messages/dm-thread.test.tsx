import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DmConversation, DmMessage } from '@sosyospark/contracts';
import { DmThread } from './dm-thread';
import * as api from './dm-api';
import { resetClientChatCooldown } from '../chat/chat-safety';

vi.mock('./dm-api', () => ({
  fetchConversation: vi.fn(),
  fetchDmMessages: vi.fn(),
  markConversationRead: vi.fn(),
  openConversation: vi.fn(),
  sendDmMessage: vi.fn(),
}));
vi.mock('../chat/chat-rules-hint', () => ({ ChatRulesHint: () => null }));
const id = '00000000-0000-4000-8000-000000000001';
const message = (n: number, mine = false): DmMessage => ({
  publicId: `00000000-0000-4000-8000-${String(n + 10).padStart(12, '0')}`,
  senderUsername: mine ? 'alice' : 'bob',
  body: `Mesaj ${n}`,
  mine,
  readAt: null,
  createdAt: new Date(Date.UTC(2026, 0, 1, 10, n)).toISOString(),
});
const conversation: DmConversation = {
  publicId: id,
  peer: {
    username: 'bob',
    displayName: 'Bob',
    avatar: { kind: 'placeholder', initials: 'B', avatarKey: null, avatarUrl: null },
  },
  lastMessageAt: null,
  lastMessagePreview: null,
  unreadCount: 1,
  canSend: true,
  cannotSendReason: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};
class Stream extends EventTarget {
  static instances: Stream[] = [];
  close = vi.fn();
  constructor() {
    super();
    Stream.instances.push(this);
  }
  emit(type: string, data: unknown) {
    this.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(data) }));
  }
}
beforeEach(() => {
  vi.clearAllMocks();
  resetClientChatCooldown();
  Stream.instances = [];
  vi.stubGlobal('EventSource', Stream);
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
  vi.mocked(api.fetchConversation).mockResolvedValue(conversation);
  vi.mocked(api.fetchDmMessages).mockResolvedValue({ messages: [message(1)], nextCursor: null });
  vi.mocked(api.markConversationRead).mockResolvedValue(undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('DM thread', () => {
  it('receives messages without refresh and marks only the visible, active conversation read', async () => {
    const view = render(<DmThread locale="tr" publicId={id} dock active={false} />);
    await screen.findByText('Mesaj 1');
    expect(api.markConversationRead).not.toHaveBeenCalled();
    act(() =>
      Stream.instances[0]!.emit('message.created', {
        conversationPublicId: id,
        message: message(2),
      }),
    );
    await screen.findByText('Mesaj 2');
    expect(api.markConversationRead).not.toHaveBeenCalled();
    view.rerender(<DmThread locale="tr" publicId={id} dock active />);
    await waitFor(() =>
      expect(api.markConversationRead).toHaveBeenCalledWith(id, message(2).publicId),
    );
    act(() =>
      Stream.instances[0]!.emit('message.created', {
        conversationPublicId: 'another-conversation',
        message: message(3),
      }),
    );
    expect(screen.queryByText('Mesaj 3')).not.toBeInTheDocument();
  });

  it('does not read messages in a hidden browser tab', async () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    render(<DmThread locale="tr" publicId={id} dock />);
    await screen.findByText('Mesaj 1');
    expect(api.markConversationRead).not.toHaveBeenCalled();
  });

  it('handles read receipts without re-fetching history or duplicating sent messages', async () => {
    vi.mocked(api.fetchDmMessages).mockResolvedValue({
      messages: [message(1, true)],
      nextCursor: null,
    });
    render(<DmThread locale="tr" publicId={id} dock />);
    await screen.findByText('Mesaj 1');
    const requests = vi.mocked(api.fetchDmMessages).mock.calls.length;
    act(() =>
      Stream.instances[0]!.emit('message.read', {
        conversationPublicId: id,
        messagePublicId: message(1).publicId,
        readAt: '2026-01-01T12:00:00.000Z',
      }),
    );
    expect(await screen.findByText(/Okundu/)).toBeInTheDocument();
    act(() =>
      Stream.instances[0]!.emit('message.created', {
        conversationPublicId: id,
        message: message(1, true),
      }),
    );
    expect(screen.getAllByText('Mesaj 1')).toHaveLength(1);
    expect(screen.getByText(/Okundu/)).toBeInTheDocument();
    expect(api.fetchDmMessages).toHaveBeenCalledTimes(requests);
  });

  it('recovers a gap larger than one page after reconnecting', async () => {
    render(<DmThread locale="tr" publicId={id} dock />);
    await screen.findByText('Mesaj 1');
    vi.mocked(api.fetchDmMessages).mockImplementation(async (_id, cursor) =>
      cursor
        ? { messages: Array.from({ length: 10 }, (_, n) => message(n + 1)), nextCursor: null }
        : { messages: Array.from({ length: 30 }, (_, n) => message(n + 11)), nextCursor: 'older' },
    );
    act(() => Stream.instances[0]!.dispatchEvent(new Event('error')));
    expect(screen.getByRole('status')).toHaveTextContent(/Bağlantı/);
    act(() => Stream.instances[0]!.dispatchEvent(new Event('open')));
    await screen.findByText('Mesaj 40');
    expect(screen.getAllByText(/^Mesaj \d+$/)).toHaveLength(40);
    expect(api.fetchDmMessages).toHaveBeenCalledWith(id, 'older');
  });

  it('does not undo a read receipt when an older HTTP snapshot finishes later', async () => {
    vi.mocked(api.fetchDmMessages).mockResolvedValue({
      messages: [message(1, true)],
      nextCursor: null,
    });
    render(<DmThread locale="tr" publicId={id} dock />);
    await screen.findByText('Mesaj 1');
    let resolvePage!: (page: { messages: DmMessage[]; nextCursor: null }) => void;
    vi.mocked(api.fetchDmMessages).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePage = resolve;
        }),
    );
    act(() => Stream.instances[0]!.dispatchEvent(new Event('open')));
    act(() =>
      Stream.instances[0]!.emit('message.read', {
        conversationPublicId: id,
        messagePublicId: message(1).publicId,
        readAt: '2026-01-01T12:00:00.000Z',
      }),
    );
    expect(screen.getByText(/Okundu/)).toBeInTheDocument();
    await act(async () => resolvePage({ messages: [message(1, true)], nextCursor: null }));
    expect(screen.getByText(/Okundu/)).toBeInTheDocument();
  });

  it('preserves a failed draft and prevents duplicate submissions', async () => {
    let rejectSend!: (error: Error) => void;
    vi.mocked(api.sendDmMessage).mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectSend = reject;
        }),
    );
    render(<DmThread locale="tr" publicId={id} dock />);
    const composer = await screen.findByRole('textbox');
    fireEvent.change(composer, { target: { value: 'Taslağım' } });
    const send = screen.getByRole('button', { name: 'Gönder' });
    fireEvent.click(send);
    fireEvent.click(send);
    expect(api.sendDmMessage).toHaveBeenCalledTimes(1);
    await act(async () => rejectSend(new Error('offline')));
    expect(composer).toHaveValue('Taslağım');
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('keeps an incoming SSE message when the initial HTTP response races with it', async () => {
    let resolvePage!: (page: { messages: DmMessage[]; nextCursor: null }) => void;
    vi.mocked(api.fetchDmMessages).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePage = resolve;
        }),
    );
    render(<DmThread locale="tr" publicId={id} dock />);
    act(() =>
      Stream.instances[0]!.emit('message.created', {
        conversationPublicId: id,
        message: message(2),
      }),
    );
    await act(async () => resolvePage({ messages: [message(1)], nextCursor: null }));
    expect(screen.getAllByText(/^Mesaj \d+$/).map((node) => node.textContent)).toEqual([
      'Mesaj 1',
      'Mesaj 2',
    ]);
  });

  it('offers a direct chat from a closed event thread and keeps writing there', async () => {
    const closedEvent: DmConversation = {
      ...conversation,
      context: { type: 'event', eventId: '00000000-0000-4000-8000-0000000000ff' },
      canSend: false,
      cannotSendReason: 'unavailable',
    };
    const directId = '00000000-0000-4000-8000-000000000002';
    const direct: DmConversation = { ...conversation, publicId: directId };
    vi.mocked(api.fetchConversation).mockImplementation(async (conversationId) =>
      conversationId === directId ? direct : closedEvent,
    );
    vi.mocked(api.openConversation).mockResolvedValue(direct);

    render(<DmThread locale="tr" publicId={id} eventTitle="Etkinlik" />);
    expect(await screen.findByText('Bu kişiye mesaj gönderilemiyor.')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Normal sohbette devam et' }));
    await waitFor(() => expect(api.openConversation).toHaveBeenCalledWith('bob'));
    await waitFor(() => expect(api.fetchDmMessages).toHaveBeenCalledWith(directId));
    expect(await screen.findByRole('textbox')).toBeEnabled();
  });

  it('does not offer a direct chat on a thread that is still open', async () => {
    vi.mocked(api.fetchConversation).mockResolvedValue({
      ...conversation,
      context: { type: 'event', eventId: '00000000-0000-4000-8000-0000000000ff' },
    });
    render(<DmThread locale="tr" publicId={id} eventTitle="Etkinlik" />);
    await screen.findByRole('textbox');
    expect(
      screen.queryByRole('button', { name: 'Normal sohbette devam et' }),
    ).not.toBeInTheDocument();
  });
});
