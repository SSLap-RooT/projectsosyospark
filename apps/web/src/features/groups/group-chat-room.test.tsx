import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GroupChannelsResponse, GroupChatMessage } from '@sosyospark/contracts';
import {
  ChatApiError,
  resetClientChatCooldown,
  startClientChatCooldown,
} from '../chat/chat-safety';
import { GroupChatRoomPage } from './group-chat-room';
import {
  createGroupChannel,
  fetchGroupChannels,
  fetchGroupChatMessages,
  markGroupChannelRead,
  sendGroupChatMessage,
} from './group-chat-api';

vi.mock('./group-chat-api', () => ({
  createGroupChannel: vi.fn(),
  fetchGroupChannels: vi.fn(),
  fetchGroupChatMessages: vi.fn(),
  markGroupChannelRead: vi.fn(),
  moderateGroupChatMessage: vi.fn(),
  sendGroupChatMessage: vi.fn(),
  updateGroupChannelTopic: vi.fn(),
}));

class MockEventSource {
  addEventListener() {}
  removeEventListener() {}
  close() {}
}

vi.stubGlobal('EventSource', MockEventSource);

const room: GroupChannelsResponse = {
  groupSlug: 'komsular',
  groupName: 'Komşular',
  viewerRole: 'admin',
  viewerCanCreateChannel: true,
  viewerCanModerate: true,
  channels: [
    {
      slug: 'genel',
      name: 'genel',
      topic: 'Mahalle sohbeti',
      isDefault: true,
      status: 'active',
      lastMessagePreview: 'Akşam etkinliğe kim geliyor?',
      lastMessageAt: '2026-08-14T18:04:00.000Z',
      unreadCount: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      slug: 'etkinlik',
      name: 'etkinlik',
      topic: null,
      isDefault: false,
      status: 'active',
      lastMessagePreview: null,
      lastMessageAt: null,
      unreadCount: 2,
      createdAt: '2026-01-02T00:00:00.000Z',
    },
  ],
  members: [
    {
      username: 'ahmet',
      displayName: 'Ahmet',
      avatarUrl: null,
      role: 'owner',
      present: true,
    },
    {
      username: 'ayse',
      displayName: 'Ayşe',
      avatarUrl: null,
      role: 'member',
      present: false,
    },
  ],
};

const messages: GroupChatMessage[] = [
  {
    publicId: '11111111-1111-4111-8111-111111111111',
    senderUsername: 'ahmet',
    body: 'Akşam etkinliğe kim geliyor?',
    deleted: false,
    mine: false,
    replyTo: null,
    createdAt: '2026-08-14T18:04:00.000Z',
  },
  {
    publicId: '22222222-2222-4222-8222-222222222222',
    senderUsername: 'ayse',
    body: 'Ben geliyorum',
    deleted: false,
    mine: true,
    replyTo: null,
    createdAt: '2026-08-14T18:05:00.000Z',
  },
  {
    publicId: '33333333-3333-4333-8333-333333333333',
    senderUsername: 'ayse',
    body: '+1',
    deleted: false,
    mine: true,
    replyTo: null,
    createdAt: '2026-08-14T18:06:00.000Z',
  },
];

describe('GroupChatRoomPage', () => {
  beforeEach(() => {
    resetClientChatCooldown();
    vi.mocked(fetchGroupChannels).mockResolvedValue(room);
    vi.mocked(fetchGroupChatMessages).mockResolvedValue({ messages, nextCursor: null });
    vi.mocked(markGroupChannelRead).mockResolvedValue(undefined);
    vi.mocked(sendGroupChatMessage).mockReset();
    let sent = 0;
    vi.mocked(sendGroupChatMessage).mockImplementation(async (_slug, _channel, body) => {
      sent += 1;
      return {
        publicId: `44444444-4444-4444-8444-44444444444${sent}`,
        senderUsername: 'ayse',
        body,
        deleted: false,
        mine: true,
        replyTo: null,
        createdAt: `2026-08-14T18:0${6 + sent}:00.000Z`,
      };
    });
  });

  it('renders a dense IRC timeline and keeps channel creation in a dialog', async () => {
    render(<GroupChatRoomPage locale="tr" slug="komsular" />);

    expect((await screen.findAllByText('#genel')).length).toBeGreaterThan(0);
    // The channel slug is rendered before either independent API request resolves.
    expect(await screen.findByText('Mahalle sohbeti')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: '#genel' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /#etkinlik/ }).length).toBeGreaterThan(0);

    expect(screen.queryByPlaceholderText('ör. etkinlik veya duyuru')).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Kanal adı' })).toBeNull();

    expect(screen.getAllByText('@ahmet').length).toBeGreaterThan(0);
    expect(screen.getByText('Akşam etkinliğe kim geliyor?')).toBeInTheDocument();
    expect(await screen.findByText('Ben geliyorum')).toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();

    const composer = screen.getByPlaceholderText('Mesaj yaz…');
    expect(composer.tagName).toBe('TEXTAREA');
    expect(composer).toHaveAttribute('rows', '1');

    await userEvent.click(screen.getAllByRole('button', { name: 'Kanal oluştur' })[0]!);
    expect(await screen.findByRole('textbox', { name: 'Kanal adı' })).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Kanal oluştur' })).toBeInTheDocument();
  });

  it('sends a reply with its original message identity and renders the returned quote', async () => {
    const original = messages[0]!;
    vi.mocked(sendGroupChatMessage).mockResolvedValueOnce({
      ...messages[1]!,
      publicId: '44444444-4444-4444-8444-444444444444',
      body: 'Ben de geleceğim',
      replyTo: {
        publicId: original.publicId,
        senderUsername: original.senderUsername,
        body: original.body,
        deleted: false,
      },
    });
    const { container } = render(<GroupChatRoomPage locale="tr" slug="komsular" />);
    const messageBody = await screen.findByRole('button', { name: original.body! });
    expect(screen.queryByRole('button', { name: 'Yanıtla: @ahmet' })).not.toBeInTheDocument();
    await userEvent.click(messageBody);
    expect(messageBody).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Yanıtla: @ahmet' }));
    expect(screen.getByText('Yanıtlanan mesaj · @ahmet')).toBeInTheDocument();
    const composer = screen.getByPlaceholderText('Mesaj yaz…');
    await userEvent.type(composer, 'Ben de geleceğim{Enter}');
    await waitFor(() =>
      expect(sendGroupChatMessage).toHaveBeenCalledWith(
        'komsular',
        'genel',
        'Ben de geleceğim',
        original.publicId,
      ),
    );
    await waitFor(() =>
      expect(container.querySelector('.irc__reply-quote')).toHaveTextContent(original.body!),
    );
    expect(screen.queryByText('Yanıtlanan mesaj · @ahmet')).not.toBeInTheDocument();
  });

  it('sends on Enter and keeps Shift+Enter from submitting', async () => {
    render(<GroupChatRoomPage locale="tr" slug="komsular" />);
    const composer = await screen.findByPlaceholderText('Mesaj yaz…');

    await userEvent.click(composer);
    await userEvent.keyboard('Ben de varım{Enter}');

    await waitFor(() => {
      expect(sendGroupChatMessage).toHaveBeenCalledWith('komsular', 'genel', 'Ben de varım');
    });
    expect(composer).toHaveFocus();
    expect(composer).toHaveValue('');

    await userEvent.keyboard('satır{Shift>}{Enter}{/Shift}iki');
    expect(sendGroupChatMessage).toHaveBeenCalledTimes(1);
    expect(composer).toHaveValue('satır\niki');
  });

  it('keeps composer focus after a successful send', async () => {
    render(<GroupChatRoomPage locale="tr" slug="komsular" />);
    const composer = await screen.findByPlaceholderText('Mesaj yaz…');

    await userEvent.click(composer);
    await userEvent.keyboard('merhaba{Enter}');
    await waitFor(() => expect(sendGroupChatMessage).toHaveBeenCalledTimes(1));
    expect(composer).toHaveFocus();
    expect(composer).toHaveValue('');
  });

  it('keeps the draft and focus when Enter is pressed during cooldown', async () => {
    render(<GroupChatRoomPage locale="tr" slug="komsular" />);
    const composer = await screen.findByPlaceholderText('Mesaj yaz…');
    startClientChatCooldown(5);
    expect(await screen.findByRole('button', { name: /sn/ })).toBeDisabled();

    await userEvent.click(composer);
    await userEvent.keyboard('ikinci mesaj{Enter}');
    expect(sendGroupChatMessage).not.toHaveBeenCalled();
    expect(composer).toHaveValue('ikinci mesaj');
    expect(composer).toHaveFocus();
    expect(screen.getByText(/saniye beklemelisin/)).toBeInTheDocument();
  });

  it('keeps composer focus when sending with the button', async () => {
    render(<GroupChatRoomPage locale="tr" slug="komsular" />);
    const composer = await screen.findByPlaceholderText('Mesaj yaz…');
    const send = await screen.findByRole('button', { name: 'Gönder' });

    await userEvent.click(composer);
    await userEvent.keyboard('merhaba');
    await userEvent.click(send);
    await waitFor(() => expect(sendGroupChatMessage).toHaveBeenCalledTimes(1));
    expect(composer).toHaveFocus();
    expect(composer).toHaveValue('');
  });

  it('shows a friendly safety message without raw error codes', async () => {
    vi.mocked(sendGroupChatMessage).mockRejectedValueOnce(
      new ChatApiError('CHAT_LINK_NOT_ALLOWED'),
    );
    render(<GroupChatRoomPage locale="tr" slug="komsular" />);
    const composer = await screen.findByPlaceholderText('Mesaj yaz…');

    await userEvent.click(composer);
    await userEvent.keyboard('https://example.com{Enter}');
    await waitFor(() => {
      expect(screen.getByText('Mesajlarda bağlantı paylaşmak yasaktır.')).toBeInTheDocument();
    });
    expect(screen.queryByText('CHAT_LINK_NOT_ALLOWED')).toBeNull();
    expect(composer).toHaveValue('https://example.com');
    expect(composer).toHaveFocus();
  });

  it('exposes compact chat rules near the composer', async () => {
    render(<GroupChatRoomPage locale="tr" slug="komsular" />);
    await screen.findByPlaceholderText('Mesaj yaz…');
    await userEvent.click(screen.getByRole('button', { name: 'Sohbet Kuralları' }));
    expect(screen.getByText('Link paylaşımı yasaktır')).toBeInTheDocument();
    expect(screen.getByText('Telefon numarası paylaşımı yasaktır')).toBeInTheDocument();
  });

  it('creates a channel from the compact dialog, not an always-visible form', async () => {
    vi.mocked(createGroupChannel).mockResolvedValue(room.channels[1]!);
    render(<GroupChatRoomPage locale="en" slug="komsular" />);

    await screen.findAllByText('#genel');
    await userEvent.click(screen.getAllByRole('button', { name: 'Create channel' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Create channel' });
    await userEvent.type(within(dialog).getByLabelText('Channel name'), 'duyuru');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Create' }));

    await waitFor(() => {
      expect(createGroupChannel).toHaveBeenCalledWith('komsular', 'duyuru', null);
    });
  });

  it('exposes mobile drawer triggers for channels and members', async () => {
    render(<GroupChatRoomPage locale="en" slug="komsular" />);
    await screen.findAllByText('#genel');

    expect(screen.getByRole('button', { name: 'Open channels' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open members' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Group' })).toBeInTheDocument();
  });
});
