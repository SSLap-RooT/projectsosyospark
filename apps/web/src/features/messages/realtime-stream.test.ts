import { afterEach, describe, expect, it, vi } from 'vitest';
import { acquireRealtimeStream } from './realtime-stream';
import { invalidateRequestCache } from '../auth/client-request-cache';
vi.mock('../auth/client-request-cache', () => ({ invalidateRequestCache: vi.fn() }));

describe('shared realtime connection', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shares one connection and only releases the listeners owned by a closing consumer', () => {
    const source = new EventTarget();
    const close = vi.fn();
    const Constructor = vi.fn(function () {
      return Object.assign(source, { close });
    });
    vi.stubGlobal('EventSource', Constructor);
    const first = acquireRealtimeStream();
    const second = acquireRealtimeStream();
    const a = vi.fn();
    const b = vi.fn();
    first.addEventListener('message.created', a);
    second.addEventListener('message.created', b);
    expect(Constructor).toHaveBeenCalledTimes(1);
    source.dispatchEvent(new Event('unread_count.updated'));
    expect(invalidateRequestCache).toHaveBeenCalledWith('unread:messages');
    source.dispatchEvent(new Event('message.created'));
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    first.close();
    first.close();
    expect(close).not.toHaveBeenCalled();
    source.dispatchEvent(new Event('message.created'));
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(2);
    second.close();
    expect(close).toHaveBeenCalledTimes(1);
    const third = acquireRealtimeStream();
    expect(Constructor).toHaveBeenCalledTimes(2);
    third.close();
  });
});
