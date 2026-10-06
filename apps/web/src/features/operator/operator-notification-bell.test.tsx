import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchUnreadCount, NOTIFICATION_COUNT_CHANGED, primeUnreadCount } from '../feed/feed-api';
import { OperatorNotificationBell } from './operator-notification-bell';

vi.mock('../feed/feed-api', () => ({
  fetchUnreadCount: vi.fn(),
  primeUnreadCount: vi.fn(),
  NOTIFICATION_COUNT_CHANGED: 'sosyospark:notification-count-changed',
}));
let stream: EventTarget & { close: ReturnType<typeof vi.fn> };

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchUnreadCount).mockResolvedValue(3);
  stream = Object.assign(new EventTarget(), { close: vi.fn() });
  vi.stubGlobal('EventSource', function MockEventSource() {
    return stream;
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('operator notification bell', () => {
  it('links to the operator inbox, highlights unread notifications and clears after reading', async () => {
    const view = render(
      <OperatorNotificationBell locale="tr" kind="business" userId="business-user" />,
    );
    const bell = await screen.findByRole('link', { name: 'Bildirimler: 3 okunmamış' });
    expect(bell).toHaveAttribute('href', '/isletme-paneli/bildirimler');
    expect(bell).toHaveClass('has-unread');
    act(() =>
      stream.dispatchEvent(
        new MessageEvent('notification.created', { data: JSON.stringify({ unreadCount: 4 }) }),
      ),
    );
    expect(screen.getByRole('link', { name: 'Bildirimler: 4 okunmamış' })).toBeInTheDocument();
    expect(primeUnreadCount).toHaveBeenCalledWith(4);
    vi.mocked(fetchUnreadCount).mockResolvedValue(0);
    act(() => window.dispatchEvent(new Event(NOTIFICATION_COUNT_CHANGED)));
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Bildirimler' })).not.toHaveClass('has-unread'),
    );
    view.unmount();
    expect(stream.close).toHaveBeenCalledOnce();
  });
});
