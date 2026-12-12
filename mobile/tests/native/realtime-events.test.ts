import { splitRealtimeEvents, splitRealtimeFrames } from '../../src/realtime-events';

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

it('extracts only a bounded invalidation identity; heartbeat and malformed data do not refresh screens', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const result = splitRealtimeFrames(
    '',
    `event: heartbeat\ndata: {}\n\nevent: post.counts_invalidated\ndata: {"postPublicId":"${id}","body":"untrusted"}\n\nevent: feed.invalidated\ndata: broken\n\n`,
  );
  expect(result.events).toEqual([{ type: 'post.counts_invalidated', postPublicId: id }]);
});
