import { splitRealtimeEvents } from '../../src/realtime-events';

it('reassembles split SSE frames and ignores heartbeat without trusting their payload', () => {
  const first = splitRealtimeEvents('', 'event: heartbeat\r\ndata: {}\r\n\r\nevent: message.cre');
  expect(first.events).toEqual([]);
  const next = splitRealtimeEvents(
    first.remainder,
    'ated\ndata: {"unsafe":"<script>"}\n\nevent: notification.created\ndata: {}\n\n',
  );
  expect(next.events).toEqual(['message.created', 'notification.created']);
  expect(next.remainder).toBe('');
  expect(() => splitRealtimeEvents('', 'x'.repeat(262145))).toThrow('REALTIME_FRAME_TOO_LARGE');
});
