import { describe, expect, it } from 'vitest';
import type { RealtimeEvent } from '../realtime/realtime.service.js';
import { messagePushEvent } from './push-event.js';

const event: RealtimeEvent = {
  channel: 'message',
  eventId: 'e1',
  recipientUserId: 'user-2',
  type: 'message.created',
  payload: {
    conversationPublicId: 'conversation-1',
    message: { publicId: 'message-1', mine: false, body: 'Private content' },
  },
};
describe('mobile event privacy and recipient filtering', () => {
  it('routes a received message without exporting its private body', () => {
    const result = messagePushEvent(event);
    expect(result?.data).toEqual({
      kind: 'message',
      messageId: 'message-1',
      conversationId: 'conversation-1',
    });
    expect(JSON.stringify(result)).not.toContain('Private content');
  });
  it('never pushes the sender echo, removed messages, province broadcasts, or read receipts', () => {
    expect(
      messagePushEvent({
        ...event,
        payload: { ...event.payload, message: { publicId: 'm', mine: true, body: 'echo' } },
      }),
    ).toBeNull();
    expect(
      messagePushEvent({
        ...event,
        payload: {
          ...event.payload,
          message: { publicId: 'm', mine: false, body: null, deleted: true },
        },
      }),
    ).toBeNull();
    const { recipientUserId: _recipient, ...broadcast } = event;
    expect(messagePushEvent({ ...broadcast, provinceId: 'province-1' })).toBeNull();
    expect(messagePushEvent({ ...event, type: 'message.read' })).toBeNull();
  });
});
