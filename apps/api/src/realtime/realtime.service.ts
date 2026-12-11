import { Injectable } from '@nestjs/common';
import type { MessageEvent } from '@nestjs/common';
import { Subject, filter, interval, map, merge, startWith } from 'rxjs';
import type { Observable } from 'rxjs';

export interface RealtimeEvent {
  channel: 'notification' | 'feed' | 'story' | 'message';
  recipientUserId?: string;
  provinceId?: string;
  type: string;
  payload: Record<string, unknown>;
  eventId: string;
}

@Injectable()
export class RealtimeService {
  private readonly events = new Subject<RealtimeEvent>();
  private readonly heartbeatIntervalMs = 15_000;

  emit(event: Omit<RealtimeEvent, 'eventId'>): void {
    this.events.next({
      ...event,
      eventId: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
    });
  }

  /** Internal opt-in observers. Existing browser streams retain their scope filtering. */
  observe(): Observable<RealtimeEvent> {
    return this.events.asObservable();
  }

  streamFor(userId: string, provinceId: string): Observable<MessageEvent> {
    const events = this.events.asObservable().pipe(
      filter((event) => {
        if (event.recipientUserId) return event.recipientUserId === userId;
        if (event.provinceId) return event.provinceId === provinceId;
        return false;
      }),
      map((event) => ({
        id: event.eventId,
        type: event.type,
        data: {
          channel: event.channel,
          ...event.payload,
        },
      })),
    );

    const heartbeat = interval(this.heartbeatIntervalMs).pipe(
      startWith(0),
      map(() => ({ type: 'heartbeat', data: { timestamp: Date.now() } })),
    );

    return merge(events, heartbeat);
  }
}
