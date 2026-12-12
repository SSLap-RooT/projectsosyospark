/** Bounded SSE framing; event data is an invalidation signal, never trusted page content. */
export function splitRealtimeEvents(previous: string, chunk: string) {
  const input = (previous + chunk).replace(/\r\n/g, '\n');
  if (input.length > 262144) throw new Error('REALTIME_FRAME_TOO_LARGE');
  const frames = input.split('\n\n'),
    remainder = frames.pop()!;
  const events = frames
    .map((frame) =>
      frame
        .split('\n')
        .find((line) => line.startsWith('event:'))
        ?.slice(6)
        .trim(),
    )
    .filter((name): name is string => !!name && name !== 'heartbeat');
  return { events, remainder };
}
