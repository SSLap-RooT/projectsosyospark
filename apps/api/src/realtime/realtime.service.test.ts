import { afterEach, describe, expect, it, vi } from 'vitest';
import { RealtimeService } from './realtime.service.js';

describe('RealtimeService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps an idle stream alive and preserves event scope filtering', async () => {
    vi.useFakeTimers();
    const realtime = new RealtimeService();
    const received: Array<{ type?: string; data: unknown }> = [];
    const subscription = realtime.streamFor('user-1', 'province-1').subscribe((event) => {
      received.push(event);
    });

    expect(received).toHaveLength(1);
    expect(received[0]?.type).toBe('heartbeat');

    realtime.emit({
      channel: 'notification',
      recipientUserId: 'user-2',
      type: 'notification.created',
      payload: {},
    });
    realtime.emit({
      channel: 'feed',
      provinceId: 'province-1',
      type: 'feed.updated',
      payload: { revision: 1 },
    });
    await vi.advanceTimersByTimeAsync(15_000);

    expect(received.map((event) => event.type)).toEqual([
      'heartbeat',
      'feed.updated',
      'heartbeat',
    ]);

    subscription.unsubscribe();
  });
});