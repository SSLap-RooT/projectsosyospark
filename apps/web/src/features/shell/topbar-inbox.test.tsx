import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getMessages } from '../locale';
import { TopbarInbox } from './topbar-inbox';
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
const network = vi.fn<typeof fetch>();
const copy = getMessages('tr');
function inbox() {
  return render(
    <TopbarInbox
      locale="tr"
      messages={copy}
      homeHref="/"
      messagesHref="/mesajlar"
      notificationsHref="/bildirimler"
      messageUnreadCount={2}
      notificationUnreadCount={0}
      messageRevision={0}
      notificationRevision={0}
      onNotificationsChanged={() => {}}
    />,
  );
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe('topbar destinations', () => {
  it('links directly to the full message page and retains its unread badge without opening a second inbox', () => {
    vi.stubGlobal('fetch', network);
    network.mockClear();
    inbox();
    expect(screen.getByRole('link', { name: copy.desktopNav.messages })).toHaveAttribute(
      'href',
      '/mesajlar',
    );
    expect(screen.getByRole('link', { name: copy.desktopNav.messages })).toHaveTextContent('2');
    expect(screen.queryByRole('button', { name: copy.desktopNav.messages })).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(network).not.toHaveBeenCalled();
  });
  it('keeps the notification popover usable and closes on Escape', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ notifications: [], nextCursor: null }), { status: 200 }),
        ),
    );
    inbox();
    await userEvent.click(screen.getByRole('button', { name: copy.a11y.openNotifications }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: copy.shell.viewAll })).toHaveAttribute(
      'href',
      '/bildirimler',
    );
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
