import { expect, it, vi } from 'vitest';
import { incomingSoundKey, notificationSound } from './notification-sound';
it('only alerts for incoming notifications and incoming, visible messages', () => {
  const event = (type: string, body: object) =>
    incomingSoundKey(new MessageEvent(type, { data: JSON.stringify(body) }));
  expect(event('notification.created', { publicId: 'notice' })).toBe('notification:notice');
  for (const type of ['message.created', 'group_chat.message.created']) {
    const message = { publicId: 'incoming', mine: false };
    expect(event(type, { message })).toBe('message:incoming');
    expect(event(type, { message: { ...message, mine: true } })).toBeNull();
    expect(event(type, { message: { ...message, deleted: true } })).toBeNull();
  }
  expect(event('unread_count.updated', { publicId: 'notice' })).toBeNull();
});
it('requires a gesture, plays a two-note sound once and releases the audio context', () => {
  const start = vi.fn(),
    close = vi.fn(async () => {}),
    connect = vi.fn();
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running';
      currentTime = 0;
      close = close;
      createOscillator() {
        return { frequency: { value: 0 }, start, stop: vi.fn(), connect: () => ({ connect }) };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
        };
      }
    },
  );
  const audio = notificationSound();
  try {
    audio.play('message:one');
    expect(start).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('pointerup'));
    audio.play('message:one');
    audio.play('message:one');
    expect(start).toHaveBeenCalledTimes(2);
  } finally {
    audio.dispose();
    vi.unstubAllGlobals();
  }
  expect(close).toHaveBeenCalledOnce();
});
