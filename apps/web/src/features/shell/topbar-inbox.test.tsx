import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { systemMessagePath } from '../auth/routes';
import { TopbarInbox } from './topbar-inbox';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
const network = vi.fn<typeof fetch>();
const response = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const message = {
  publicId: '00000000-0000-4000-8000-000000000001',
  templateKey: 'custom',
  subject: 'Destek yanıtı',
  body: 'Talebiniz yanıtlandı',
  preview: 'Talebiniz yanıtlandı',
  senderLabel: 'SosyoSpark',
  entityType: null,
  entityPublicId: null,
  ctaLabel: null,
  ctaPath: null,
  readAt: null,
  archivedAt: null,
  createdAt: '2026-09-01T10:00:00.000Z',
};
const copy = getMessages('tr');
beforeEach(() => {
  network.mockReset();
  vi.stubGlobal('fetch', network);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function openInbox() {
  render(
    <TopbarInbox
      locale="tr"
      messages={copy}
      homeHref="/"
      messagesHref="/mesajlar"
      notificationsHref="/bildirimler"
      messageUnreadCount={1}
      notificationUnreadCount={0}
      messageRevision={0}
      notificationRevision={0}
      onNotificationsChanged={() => {}}
    />,
  );
  await userEvent.click(screen.getByRole('button', { name: copy.desktopNav.messages }));
}

describe('message menu', () => {
  it('shows the unread system message once and links directly to its detail', async () => {
    network.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/conversations')) return response({ conversations: [], nextCursor: null });
      if (url.endsWith('/group-chats')) return response({ rooms: [] });
      return response({ messages: [message], unreadCount: 1, nextCursor: null });
    });
    await openInbox();
    const link = await screen.findByRole('link', { name: /SosyoSpark · Destek yanıtı/ });
    expect(link).toHaveAttribute('href', systemMessagePath('tr', message.publicId));
    expect(link).toHaveClass('is-unread');
    expect(screen.getAllByRole('link', { name: /SosyoSpark · Destek yanıtı/ })).toHaveLength(1);
    expect(screen.queryByText('Henüz mesajınız yok.')).not.toBeInTheDocument();
  });

  it('keeps unread system messages and excludes read or archived messages when another source fails', async () => {
    network.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/conversations')) throw new Error('offline');
      if (url.endsWith('/group-chats')) return response({ rooms: [] });
      return response({
        messages: [
          message,
          {
            ...message,
            publicId: '00000000-0000-4000-8000-000000000002',
            subject: 'Okunmuş duyuru',
            createdAt: '2026-10-01T10:00:00.000Z',
            readAt: '2026-10-01T11:00:00.000Z',
          },
          {
            ...message,
            publicId: '00000000-0000-4000-8000-000000000003',
            subject: 'Arşivlenmiş duyuru',
            archivedAt: '2026-10-01T11:00:00.000Z',
          },
        ],
        unreadCount: 1,
        nextCursor: null,
      });
    });
    await openInbox();
    await screen.findByRole('link', { name: /SosyoSpark · Destek yanıtı/ });
    const links = within(screen.getByRole('list')).getAllByRole('link');
    expect(links[0]).toHaveAttribute('href', systemMessagePath('tr', message.publicId));
    expect(links).toHaveLength(1);
    expect(screen.queryByText(/Okunmuş duyuru|Arşivlenmiş duyuru/)).not.toBeInTheDocument();
    expect(network.mock.calls.filter(([url]) => String(url).includes('/system-messages'))).toEqual([
      [expect.stringContaining('unread=true'), expect.any(Object)],
    ]);
    expect(screen.getByText(copy.shell.errorBody)).toBeInTheDocument();
  });
});
