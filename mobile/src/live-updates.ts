import { useEffect, useRef } from 'react';

export type NativeLiveEvent = { type: string; postPublicId?: string };
const listeners = new Set<(event: NativeLiveEvent) => void>();
export function publishLiveEvent(event: NativeLiveEvent) {
  for (const listener of listeners) listener(event);
}
export function subscribeLiveEvents(listener: (event: NativeLiveEvent) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function useLiveUpdate(matches: (event: NativeLiveEvent) => boolean, update: () => void) {
  const latest = useRef({ matches, update });
  latest.current = { matches, update };
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = subscribeLiveEvents((event) => {
      if (!latest.current.matches(event) || timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        latest.current.update();
      }, 150);
    });
    return () => {
      stop();
      if (timer) clearTimeout(timer);
    };
  }, []);
}
export function resourceMatches(identity: string, event: NativeLiveEvent) {
  if (event.type.startsWith('notification.')) return /notif|system-inbox/.test(identity);
  if (
    event.type.startsWith('message.') ||
    event.type.startsWith('group_chat.') ||
    event.type.startsWith('dm.')
  )
    return /message|conversation|group-channel|group-inbox/.test(identity);
  if (/^stor(?:y|ies)\./.test(event.type)) return /stor/.test(identity);
  return event.type === 'feed.invalidated' && /feed/.test(identity);
}
