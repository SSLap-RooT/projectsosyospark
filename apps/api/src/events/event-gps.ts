import { HttpException } from '@nestjs/common';
import {
  eventGpsSchema,
  mapMeters,
  type EventGps,
  type GpsRequest,
  type GpsProgress,
} from '@sosyospark/contracts';
import { randomUUID } from 'node:crypto';
import type { EventRow } from './events.repository.js';

const lifetime = 150000;
type Visit = {
  session: string;
  revision: string;
  binding: string;
  updated: number;
  first: number;
  last: number;
  fix: number;
  count: number;
  seconds: number;
  ends: number;
};
function binding(e: EventRow) {
  return JSON.stringify([
    e.id,
    e.viewerParticipationPublicId,
    e.viewerJoinedAt,
    e.startsAt,
    e.endsAt,
    eventGpsSchema.parse(e.gpsAttendance),
  ]);
}
export function eligible(e: EventRow, now: number) {
  return (
    e.status === 'published' &&
    !!e.gpsAttendance &&
    e.viewerParticipationStatus === 'confirmed' &&
    !!e.viewerParticipationPublicId &&
    !e.viewerVerifiedAt &&
    now >= new Date(e.startsAt).getTime() - 900000 &&
    now < new Date(e.endsAt).getTime()
  );
}
function reject(): never {
  throw new HttpException({ code: 'EVENT_GPS_INACTIVE' }, 409);
}

// Like Live Map, this is deliberately volatile in the single API process.
// Keep times and a consent binding only. Never store a member's coordinates.
export class GpsVisits {
  private active = new Map<string, Visit>();
  prune(now: number) {
    for (const [id, v] of this.active)
      if (now >= v.ends || now - v.updated >= lifetime) this.active.delete(id);
  }
  stop(id: string, session: string, revision: string) {
    const v = this.active.get(id);
    if (v?.session === session && v.revision === revision) this.active.delete(id);
  }
  ready(e: EventRow, id: string, session: string, now: number) {
    const v = this.active.get(id);
    return (
      eligible(e, now) &&
      v?.session === session &&
      v.binding === binding(e) &&
      v.seconds === 600 &&
      now - v.last < lifetime
    );
  }
  process(
    e: EventRow,
    id: string,
    session: string,
    request: Exclude<GpsRequest, { action: 'stop' }>,
    now: number,
  ): GpsProgress {
    if (!eligible(e, now)) return reject();
    const config: EventGps = eventGpsSchema.parse(e.gpsAttendance);
    if (request.action === 'start') {
      if (JSON.stringify(config) !== JSON.stringify(eventGpsSchema.parse(request.config)))
        return reject();
      const revision = randomUUID();
      this.active.set(id, {
        revision,
        session,
        binding: binding(e),
        updated: now,
        ends: new Date(e.endsAt).getTime(),
        first: 0,
        last: 0,
        fix: 0,
        count: 0,
        seconds: 0,
      });
      return { revision, state: 'started', seconds: 0 };
    }
    const v = this.active.get(id);
    if (
      !v ||
      v.revision !== request.revision ||
      v.session !== session ||
      v.binding !== binding(e) ||
      now - v.updated >= lifetime
    )
      return reject();
    const { revision } = v;
    if (request.mocked) {
      this.active.delete(id);
      throw new HttpException({ code: 'EVENT_GPS_MOCKED' }, 422);
    }
    v.updated = now;
    const invalid =
      request.at < now - 45000 || request.at > now + 10000 || request.at <= v.fix
        ? 'stale'
        : request.accuracy <= 0 || request.accuracy > 30
          ? 'accuracy'
          : mapMeters(config, request) > config.radius || (request.speed ?? 0) > 4
            ? 'outside'
            : null;
    if (invalid) {
      v.first = v.last = v.count = v.seconds = 0;
      return { revision, state: invalid, seconds: 0 };
    }
    if (!v.last || now - v.last >= lifetime || request.at - v.fix >= lifetime) {
      v.first = now;
      v.count = 0;
      v.seconds = 0;
    }
    if (!v.count || now - v.last >= 30000) {
      v.last = now;
      v.fix = request.at;
      v.count++;
      v.seconds = Math.min(v.count >= 6 ? 600 : 599, Math.floor((now - v.first) / 1000));
    }
    return {
      revision,
      seconds: v.seconds,
      state: v.seconds < 600 ? 'waiting' : config.mode === 'gps_qr' ? 'qr' : 'verified',
    };
  }
}
