import { badgeDefinitionSchema } from '@sosyospark/contracts';

export const tenEventsBadge = badgeDefinitionSchema.parse({
  publicId: '00000000-0000-4000-8000-000000000001',
  slug: 'ten_events',
  category: 'event',
  name: { tr: 'ten_events', en: 'Event explorer', de: 'Veranstaltungsentdecker' },
  description: {
    tr: 'event_attendance_count',
    en: 'Attend ten events.',
    de: 'An zehn Veranstaltungen teilnehmen.',
  },
  sortOrder: 30,
  active: true,
  requirementType: 'event_attendance_count',
  requirementThreshold: 10,
  iconUrl: null,
  createdAt: '2026-09-01T10:00:00.000Z',
  updatedAt: '2026-09-01T10:00:00.000Z',
});

export const fiveEventsBadge = badgeDefinitionSchema.parse({
  ...tenEventsBadge,
  publicId: '00000000-0000-4000-8000-000000000002',
  slug: 'five_events',
  name: { tr: 'five_events', en: 'Attend five events', de: 'An fünf Veranstaltungen teilnehmen' },
  description: {
    tr: 'Beş etkinlikte toplulukla buluş.',
    en: 'Attend five events.',
    de: 'An fünf Veranstaltungen teilnehmen.',
  },
  requirementThreshold: 5,
  active: false,
});
