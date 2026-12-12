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

export function splitRealtimeFrames(previous: string, chunk: string) {
  const framed = splitRealtimeEvents(previous, chunk);
  const complete = (previous + chunk).replace(/\r\n/g, '\n').split('\n\n');
  complete.pop();
  const events = complete.flatMap((frame) => {
    const type = frame
      .split('\n')
      .find((line) => line.startsWith('event:'))
      ?.slice(6)
      .trim();
    if (!type || type === 'heartbeat') return [];
    let data: unknown;
    try {
      data = JSON.parse(
        frame
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n'),
      );
    } catch {
      return [];
    }
    const id =
      data && typeof data === 'object' && 'postPublicId' in data ? data.postPublicId : undefined;
    return [
      {
        type,
        ...(typeof id === 'string' && /^[a-f0-9-]{36}$/i.test(id) ? { postPublicId: id } : {}),
      },
    ];
  });
  return { events, remainder: framed.remainder };
}
