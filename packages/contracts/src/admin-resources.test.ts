import { describe, expect, it } from 'vitest';
import { adminEventsQuerySchema, adminEventUpdateSchema } from './events.js';
import {
  adminGroupRemoveSchema,
  adminGroupsQuerySchema,
  adminGroupUpdateSchema,
  createGroupRequestSchema,
  updateGroupRequestSchema,
} from './groups.js';

describe('administrative resource contracts', () => {
  it('limits the primary selection to one and reserves the additional News field for administrative updates', () => {
    const first = '00000000-0000-4000-8000-000000000001';
    const second = '00000000-0000-4000-8000-000000000002';
    const payload = {
      name: 'Local group',
      description: 'A local interest group',
      scope: 'district',
      interestCategoryPublicId: first,
      interestPublicIds: [first],
    };
    expect(createGroupRequestSchema.safeParse(payload).success).toBe(true);
    expect(
      createGroupRequestSchema.safeParse({ ...payload, interestPublicIds: [first, second] })
        .success,
    ).toBe(false);
    expect(updateGroupRequestSchema.safeParse({ interestPublicIds: [first, second] }).success).toBe(
      false,
    );
    expect(
      createGroupRequestSchema.safeParse({ ...payload, newsInterestPublicId: second }).success,
    ).toBe(false);
    expect(updateGroupRequestSchema.safeParse({ newsInterestPublicId: second }).success).toBe(
      false,
    );
    expect(adminGroupUpdateSchema.parse({ newsInterestPublicId: second })).toEqual({
      newsInterestPublicId: second,
    });
    expect(adminGroupUpdateSchema.parse({ newsInterestPublicId: null })).toEqual({
      newsInterestPublicId: null,
    });
  });
  it('accepts only content edits and trims text', () => {
    expect(adminGroupUpdateSchema.parse({ name: '  Walkers  ' })).toEqual({ name: 'Walkers' });
    expect(
      adminEventUpdateSchema.parse({
        title: '  Park walk  ',
        summary: null,
        agendaText: '  Meet  ',
      }),
    ).toEqual({ title: 'Park walk', summary: null, agendaText: 'Meet' });
  });

  it.each(['scope', 'provinceId', 'districtId', 'creatorUserId', 'ownerUserId', 'role', 'status'])(
    'rejects group authority or geography field %s even alongside valid content',
    (field) => {
      expect(
        adminGroupUpdateSchema.safeParse({ name: 'Walkers', [field]: 'changed' }).success,
      ).toBe(false);
    },
  );

  it.each([
    'scope',
    'provinceId',
    'districtId',
    'organizerType',
    'groupSlug',
    'creatorUserId',
    'startsAt',
    'endsAt',
    'registrationDeadline',
    'capacity',
    'hostingMode',
    'venueName',
    'paymentState',
    'attendanceMode',
    'status',
  ])('rejects protected event field %s even alongside valid content', (field) => {
    expect(
      adminEventUpdateSchema.safeParse({ title: 'Park walk', [field]: 'changed' }).success,
    ).toBe(false);
  });

  it('rejects empty and invalid content updates', () => {
    for (const schema of [adminGroupUpdateSchema, adminEventUpdateSchema]) {
      expect(schema.safeParse({}).success).toBe(false);
      expect(schema.safeParse({ description: 'short' }).success).toBe(false);
      expect(schema.safeParse({ categorySlug: '' }).success).toBe(false);
    }
    expect(adminGroupUpdateSchema.safeParse({ name: 'x'.repeat(121) }).success).toBe(false);
    expect(adminEventUpdateSchema.safeParse({ title: 'x'.repeat(161) }).success).toBe(false);
  });

  it('validates pagination and resource-specific statuses', () => {
    for (const schema of [adminGroupsQuerySchema, adminEventsQuerySchema]) {
      expect(schema.parse({})).toEqual({ limit: 20 });
      expect(schema.parse({ limit: '30' })).toEqual({ limit: 30 });
      for (const query of [{ limit: 0 }, { limit: 31 }, { limit: 1.5 }, { cursor: 'invalid' }]) {
        expect(schema.safeParse(query).success).toBe(false);
      }
      expect(schema.parse({ cursor: '00000000-0000-4000-8000-000000000001' }).cursor).toBeDefined();
    }
    expect(adminGroupsQuerySchema.safeParse({ status: 'published' }).success).toBe(false);
    expect(adminEventsQuerySchema.safeParse({ status: 'active' }).success).toBe(false);
    expect(adminGroupsQuerySchema.parse({ status: 'archived' }).status).toBe('archived');
    expect(adminEventsQuerySchema.parse({ status: 'cancelled' }).status).toBe('cancelled');
  });

  it('requires a bounded, trimmed reason for group archival', () => {
    for (const input of [{}, { reason: '' }, { reason: ' \n\t ' }, { reason: 'x'.repeat(1001) }]) {
      expect(adminGroupRemoveSchema.safeParse(input).success).toBe(false);
    }
    expect(adminGroupRemoveSchema.parse({ reason: '  Reviewed  ' })).toEqual({
      reason: 'Reviewed',
    });
    expect(adminGroupRemoveSchema.safeParse({ reason: 'Reviewed', force: true }).success).toBe(
      false,
    );
  });
});
