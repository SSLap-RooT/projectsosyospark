import type {
  EventOrganizerType,
  EventParticipationStatus,
  EventStatus,
  GroupMembershipRole,
} from '@sosyospark/contracts';
import type { ViewerScope } from '../locations/viewer-scope.js';

export interface EventPolicyResource {
  readonly creatorUserId: string | null;
  readonly organizerType: EventOrganizerType;
  readonly organizerUserId: string | null;
  readonly organizerGroupId: string | null;
  readonly scope: 'province' | 'district';
  readonly provinceId: string;
  readonly districtId: string | null;
  readonly status: EventStatus;
  readonly eventType?: 'scheduled' | 'instant';
  readonly startsAt: Date | string;
  readonly endsAt: Date | string;
  readonly registrationDeadline: Date | string;
  readonly confirmedCount: number;
  readonly capacity: number;
  readonly viewerGroupRole?: GroupMembershipRole | null;
  readonly viewerIsGroupRepresentative?: boolean;
}

export function canAdminModerateEvent(scope: ViewerScope, event: EventPolicyResource): boolean {
  if (scope.platformRole === 'super_admin') return true;
  if (scope.platformRole === 'province_admin') return scope.adminProvinceId === event.provinceId;
  if (scope.platformRole === 'district_admin') {
    return (
      event.scope === 'district' &&
      scope.adminProvinceId === event.provinceId &&
      scope.adminDistrictId === event.districtId
    );
  }
  return false;
}

/** Rejection closes an unapproved application even after its scheduled end. */
export function canRejectPendingEvent(
  scope: ViewerScope | undefined,
  event: EventPolicyResource,
  toStatus: EventStatus,
): boolean {
  return (
    !!scope &&
    event.status === 'pending_approval' &&
    toStatus === 'rejected' &&
    canAdminModerateEvent(scope, event)
  );
}

export function canDirectPublishAsPlatformAdmin(scope: ViewerScope, event: EventPolicyResource) {
  return event.organizerType === 'platform_admin' && canAdminModerateEvent(scope, event);
}

function canOrganizeEvent(scope: ViewerScope, event: EventPolicyResource): boolean {
  if (event.organizerType === 'user' || event.organizerType === 'platform_admin') {
    return event.organizerUserId === scope.userId;
  }
  return (
    event.viewerGroupRole === 'owner' ||
    event.viewerGroupRole === 'admin' ||
    (event.viewerIsGroupRepresentative === true && event.viewerGroupRole != null)
  );
}

export function hasEventEnded(
  event: Pick<EventPolicyResource, 'status' | 'endsAt'>,
  now = new Date(),
): boolean {
  return event.status === 'completed' || asDate(event.endsAt) <= now;
}

export function canEditEvent(
  scope: ViewerScope,
  event: EventPolicyResource,
  now = new Date(),
): boolean {
  return !hasEventEnded(event, now) && canManageEventParticipants(scope, event);
}

export function canSubmitEvent(scope: ViewerScope, event: EventPolicyResource): boolean {
  return (
    canOrganizeEvent(scope, event) &&
    !hasEventEnded(event) &&
    (event.status === 'draft' ||
      event.status === 'rejected' ||
      event.status === 'changes_requested')
  );
}

export function canManageEventParticipants(
  scope: ViewerScope,
  event: EventPolicyResource,
): boolean {
  return canOrganizeEvent(scope, event) || canAdminModerateEvent(scope, event);
}

export function canOpenCheckInSession(scope: ViewerScope, event: EventPolicyResource): boolean {
  return event.status === 'published' && canManageEventParticipants(scope, event);
}

export function assertEventTransitionAllowed(params: {
  from: EventStatus;
  to: EventStatus;
  isDirectPlatformAdminPublish: boolean;
}): boolean {
  const { from, to, isDirectPlatformAdminPublish } = params;
  if (from === 'draft' && to === 'published') return isDirectPlatformAdminPublish;
  if (
    (from === 'draft' || from === 'rejected' || from === 'changes_requested') &&
    to === 'pending_approval'
  ) {
    return true;
  }
  if (from === 'pending_approval' && ['published', 'rejected', 'changes_requested'].includes(to)) {
    return true;
  }
  if (from === 'published' && ['cancelled', 'completed', 'suspended'].includes(to)) {
    return true;
  }
  return false;
}

export function canJoinEvent(event: EventPolicyResource, now: Date): boolean {
  const timeIsOpen =
    event.eventType === 'instant'
      ? asDate(event.startsAt) <= now && asDate(event.endsAt) > now
      : asDate(event.startsAt) > now;
  return event.status === 'published' && timeIsOpen && asDate(event.registrationDeadline) >= now;
}

export type EventJoinCta =
  | 'join'
  | 'joined'
  | 'join_waitlist'
  | 'waitlisted'
  | 'capacity_full'
  | 'registration_closed'
  | 'cancelled'
  | 'completed'
  | 'unavailable';

export function eventJoinCta(
  event: Pick<
    EventPolicyResource,
    | 'status'
    | 'eventType'
    | 'startsAt'
    | 'endsAt'
    | 'registrationDeadline'
    | 'confirmedCount'
    | 'capacity'
  > & {
    participationStatus?: EventParticipationStatus | null;
  },
  now: Date,
): EventJoinCta {
  if (event.status === 'cancelled') return 'cancelled';
  if (event.status === 'completed') return 'completed';
  const participation = event.participationStatus ?? null;
  if (participation === 'confirmed' || participation === 'checked_in') return 'joined';
  if (participation === 'waitlisted') return 'waitlisted';
  if (event.status !== 'published') return 'unavailable';
  const timeIsClosed =
    event.eventType === 'instant'
      ? asDate(event.startsAt) > now || asDate(event.endsAt) <= now
      : asDate(event.startsAt) <= now;
  if (timeIsClosed || asDate(event.registrationDeadline) < now) {
    return 'registration_closed';
  }
  if (event.confirmedCount >= event.capacity) return 'join_waitlist';
  return 'join';
}

export function isActiveParticipation(status: EventParticipationStatus): boolean {
  return status === 'confirmed' || status === 'waitlisted' || status === 'checked_in';
}

export const ATTENDANCE_WINDOW = {
  selfPresentOpenBeforeMs: 60 * 60 * 1000,
  selfPresentCloseAfterMs: 60 * 60 * 1000,
  ticketScanOpenBeforeMs: 6 * 60 * 60 * 1000,
} as const;

export type AttendanceLevel = 'none' | 'self_present' | 'verified';

export function isRegisteredParticipant(status: EventParticipationStatus | null | undefined) {
  return status === 'confirmed' || status === 'checked_in';
}

export function isIndividualEventOwner(
  scope: Pick<ViewerScope, 'userId'>,
  event: Pick<EventPolicyResource, 'organizerType' | 'organizerUserId'>,
): boolean {
  return event.organizerType === 'user' && event.organizerUserId === scope.userId;
}

export function canSendEventChatMessage(params: {
  event: Pick<EventPolicyResource, 'organizerType' | 'organizerUserId' | 'endsAt'>;
  actorUserId: string;
  peerUserId: string;
  participantUserId: string;
  participationStatus: EventParticipationStatus | null | undefined;
  now: Date;
}): boolean {
  const organizerUserId = params.event.organizerUserId;
  if (params.event.organizerType !== 'user' || !organizerUserId) return false;
  if (organizerUserId === params.participantUserId) return false;
  if (!isRegisteredParticipant(params.participationStatus)) return false;
  if (asDate(params.event.endsAt) <= params.now) return false;

  return (
    (params.actorUserId === organizerUserId && params.peerUserId === params.participantUserId) ||
    (params.actorUserId === params.participantUserId && params.peerUserId === organizerUserId)
  );
}

export function canCancelOwnParticipation(params: {
  event: Pick<EventPolicyResource, 'status' | 'startsAt'> &
    Partial<Pick<EventPolicyResource, 'endsAt' | 'eventType'>>;
  participationStatus: EventParticipationStatus | null | undefined;
  now: Date;
}): boolean {
  return (
    params.event.status === 'published' &&
    (params.event.eventType === 'instant'
      ? !!params.event.endsAt && asDate(params.event.endsAt) > params.now
      : asDate(params.event.startsAt) > params.now) &&
    (params.participationStatus === 'confirmed' || params.participationStatus === 'waitlisted')
  );
}

export function isSelfPresentWindowOpen(
  event: Pick<EventPolicyResource, 'status' | 'startsAt' | 'endsAt'>,
  now: Date,
): boolean {
  if (event.status === 'cancelled' || event.status === 'suspended') return false;
  if (event.status !== 'published' && event.status !== 'completed') return false;
  const start = asDate(event.startsAt).getTime();
  const end = asDate(event.endsAt).getTime();
  const at = now.getTime();
  return (
    at >= start - ATTENDANCE_WINDOW.selfPresentOpenBeforeMs &&
    at <= end + ATTENDANCE_WINDOW.selfPresentCloseAfterMs
  );
}

export function canMarkSelfPresent(params: {
  scope: Pick<ViewerScope, 'userId'>;
  event: Pick<
    EventPolicyResource,
    'status' | 'startsAt' | 'endsAt' | 'organizerType' | 'organizerUserId'
  >;
  participationStatus: EventParticipationStatus | null | undefined;
  now: Date;
}): boolean {
  return (
    !isIndividualEventOwner(params.scope, params.event) &&
    isRegisteredParticipant(params.participationStatus) &&
    isSelfPresentWindowOpen(params.event, params.now)
  );
}

export function mergeAttendanceLevel(
  current: AttendanceLevel,
  incoming: Exclude<AttendanceLevel, 'none'>,
): Exclude<AttendanceLevel, 'none'> {
  if (current === 'verified' || incoming === 'verified') return 'verified';
  return 'self_present';
}

export function publishedCriticalFieldsChanged(input: Record<string, unknown>): boolean {
  return ['capacity', 'startsAt', 'endsAt', 'registrationDeadline', 'scope', 'hostingMode'].some(
    (key) => key in input,
  );
}

function asDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}
