import { eventSchema, groupSchema } from '@sosyospark/contracts';

export const publicId = '00000000-0000-4000-8000-000000000001';
export const nextId = '00000000-0000-4000-8000-000000000002';
export const now = new Date('2026-10-01T10:00:00.000Z');

const common = {
  publicId,
  slug: 'community-walk',
  description: 'A community walk through the local park.',
  category: { slug: 'community', nameKey: 'community' },
  scope: 'district',
  provinceId: '00000000-0000-4000-8000-000000000010',
  districtId: '00000000-0000-4000-8000-000000000011',
  rejectionReason: null,
  submittedAt: null,
  createdAt: '2026-09-01T10:00:00.000Z',
  // Administrative access must not depend on the viewer being a resource owner.
  viewerCanEdit: false,
  viewerCanSubmit: false,
};

export const group = groupSchema.parse({
  ...common,
  name: 'Community walkers',
  interestCategoryPublicId: '11111111-1111-4111-8111-111111111111',
  interests: [
    { publicId: '22222222-2222-4222-8222-222222222222', slug: 'walking', name: 'Walking' },
  ],
  interestReviewRequired: false,
  status: 'active',
  memberCount: 4,
  postCount: 0,
  approvedAt: null,
  viewerMembership: null,
  viewerCanManage: false,
  viewerCanManageMembers: false,
  viewerCanModeratePosts: false,
});

export const event = eventSchema.parse({
  ...common,
  title: 'Community walk',
  organizer: {
    type: 'group',
    displayName: group.name,
    groupSlug: group.slug,
    username: null,
  },
  eventType: 'scheduled',
  status: 'published',
  isFree: true,
  provinceName: 'Antalya',
  districtName: 'Muratpaşa',
  provinceSlug: 'antalya',
  districtSlug: 'muratpasa',
  capacity: 20,
  confirmedCount: 4,
  waitlistCount: 0,
  remainingCapacity: 16,
  startsAt: '2026-10-01T11:00:00.000Z',
  endsAt: '2026-10-01T12:00:00.000Z',
  registrationDeadline: '2026-10-01T10:30:00.000Z',
  venueName: 'Local park',
  addressText: null,
  mapsUrl: null,
  officialHost: null,
  summary: 'A morning walk',
  agendaText: null,
  participantNotes: null,
  contactName: null,
  contactPhone: null,
  contactEmail: null,
  contactUrl: null,
  publicParticipantList: false,
  publishedAt: null,
  cancelledAt: null,
  cancellationReason: null,
  completedAt: null,
  viewerParticipation: null,
  viewerCanJoin: false,
  viewerCanCancelParticipation: false,
  viewerCanManageParticipants: false,
  viewerCanCheckIn: false,
  joinCta: 'unavailable',
});

export function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function errorResponse(status: number) {
  return response(
    { code: 'ADMIN_FORBIDDEN', message: 'Internal diagnostic', requestId: 'test-request' },
    status,
  );
}
