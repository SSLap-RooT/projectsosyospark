import { NotificationsService } from '../notifications/notifications.service.js';
import { afterAll, describe, expect, it } from 'vitest';
import { buildDatabaseUrl, loadDatabaseEnv } from '@sosyospark/config';
import { createDatabaseClient } from '@sosyospark/database';
import { FinancialLedgerService } from '../finance/finance.service.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { EventHostingService } from './event-hosting.service.js';

const env = loadDatabaseEnv(process.env);
const database = createDatabaseClient({ connectionString: buildDatabaseUrl(env), max: 2 });
const notifications = new NotificationsService(database, {
  emit() {},
} as unknown as ConstructorParameters<typeof NotificationsService>[1]);
const service = new EventHostingService(
  database,
  new FinancialLedgerService(database),
  notifications,
);

async function superAdminScope(): Promise<ViewerScope> {
  const [row] = await database.sql<
    {
      user_id: string;
      province_id: string;
      district_id: string;
      province_slug: string;
      district_slug: string;
      changed_at: Date | string;
    }[]
  >`
    select pra.user_id, ul.province_id, ul.district_id,
      p.slug as province_slug, d.slug as district_slug, ul.changed_at
    from platform_role_assignments pra
    join users u on u.id = pra.user_id and u.status = 'active'
    join user_locations ul on ul.user_id = pra.user_id
    join provinces p on p.id = ul.province_id
    join districts d on d.id = ul.district_id
    where pra.role = 'super_admin' and pra.active = true and pra.revoked_at is null
    order by pra.created_at asc
    limit 1
  `;
  if (!row) throw new Error('EVENT_HOSTING_TEST_REQUIRES_SUPER_ADMIN');
  const changedAt = new Date(row.changed_at);
  return {
    userId: row.user_id,
    provinceId: row.province_id,
    districtId: row.district_id,
    provinceSlug: row.province_slug,
    districtSlug: row.district_slug,
    locationChangedAt: changedAt,
    nextLocationChangeAt: new Date(changedAt.getTime() + 30 * 86_400_000),
    platformRole: 'super_admin',
    adminProvinceId: null,
    adminDistrictId: null,
  };
}

async function sealedRoundFixture(scope: ViewerScope) {
  const [category] = await database.sql<{ id: string }[]>`
    select id from event_categories where active = true order by position, id limit 1
  `;
  if (!category) throw new Error('EVENT_HOSTING_TEST_REQUIRES_EVENT_CATEGORY');
  const [event] = await database.sql<{ id: string; public_id: string }[]>`
    insert into events (
      slug, title, description, category_id, organizer_type, organizer_user_id,
      province_id, district_id, scope, status, hosting_mode, is_free, capacity,
      starts_at, ends_at, registration_deadline, venue_name
    ) values (
      ${`hosting-open-${crypto.randomUUID()}`}, 'Sealed threshold integration event',
      'Sealed threshold integration event description.', ${category.id},
      'platform_admin', ${scope.userId}, ${scope.provinceId}, ${scope.districtId},
      'district', 'published', 'sealed_hosting_bid', true, 40,
      '2036-09-20T12:00:00Z', '2036-09-20T15:00:00Z', '2036-09-19T12:00:00Z', null
    ) returning id, public_id
  `;
  if (!event) throw new Error('EVENT_HOSTING_TEST_EVENT_CREATE_FAILED');
  const [round] = await database.sql<{ id: string; public_id: string }[]>`
    insert into event_auctions (
      event_id, mode, province_id, district_id, scope, minimum_capacity,
      minimum_registration_count, opens_at, closes_at, created_by_user_id, required_participation_credits
    ) values (
      ${event.id}, 'sealed_hosting_bid', ${scope.provinceId}, ${scope.districtId},
      'district', 40, 25, '2026-08-01T00:00:00Z', '2036-09-19T00:00:00Z',
      ${scope.userId}, 1
    ) returning id, public_id
  `;
  if (!round) throw new Error('EVENT_HOSTING_TEST_ROUND_CREATE_FAILED');
  return { event, round };
}

async function cleanupFixture(fixture: Awaited<ReturnType<typeof sealedRoundFixture>>) {
  await database.sql.begin(async (sql) => {
    await sql`
      delete from admin_audit_events
      where target_public_id = ${fixture.round.public_id}
        or metadata->>'eventPublicId' = ${fixture.event.public_id}
    `;
    await sql`delete from auction_status_history where auction_id = ${fixture.round.id}`;
    await sql`delete from event_auctions where id = ${fixture.round.id}`;
    await sql`delete from events where id = ${fixture.event.id}`;
  });
}

afterAll(async () => {
  await database.close();
});

describe('event hosting sealed round opening', () => {
  it.each(['province_admin', 'district_admin'] as const)(
    'gives %s full local hosting access and denies neighboring regions',
    async (role) => {
      const superScope = await superAdminScope();
      const fixture = await sealedRoundFixture(superScope);
      const email = `hosting-regional-${crypto.randomUUID()}@example.test`;
      const [actor] = await database.sql<
        { id: string }[]
      >`insert into users(email, normalized_email, status) values (${email}, ${email}, 'active') returning id`;
      const scope: ViewerScope = {
        ...superScope,
        userId: actor!.id,
        platformRole: role,
        adminProvinceId: superScope.provinceId,
        adminDistrictId: role === 'district_admin' ? superScope.districtId : null,
      };
      await database.sql`insert into platform_role_assignments(user_id, role, province_id, district_id) values (${scope.userId}, ${role}, ${scope.adminProvinceId}, ${scope.adminDistrictId})`;
      try {
        expect(
          (await service.listManagedRounds(scope)).some(
            (round) => round.publicId === fixture.round.public_id,
          ),
        ).toBe(true);
        await service.reviewRound(scope, fixture.round.public_id, { decision: 'approve' });
        expect(
          (await service.getManagedRound(scope, fixture.round.public_id, true)).approvalStatus,
        ).toBe('approved');
        const [other] = await database.sql<
          { province_id: string; district_id: string }[]
        >`select p.id as province_id, d.id as district_id from provinces p join districts d on d.province_id = p.id where p.id <> ${scope.provinceId} limit 1`;
        const outside: ViewerScope = {
          ...scope,
          adminProvinceId: other!.province_id,
          adminDistrictId: role === 'district_admin' ? other!.district_id : null,
        };
        expect(
          (await service.listManagedRounds(outside)).some(
            (round) => round.publicId === fixture.round.public_id,
          ),
        ).toBe(false);
        await expect(
          service.reviewRound(outside, fixture.round.public_id, {
            decision: 'reject',
            reason: 'Outside region',
          }),
        ).rejects.toMatchObject({ status: 403 });
        await expect(
          service.getManagedRound(outside, fixture.round.public_id, true),
        ).rejects.toMatchObject({ status: 403 });
        if (role === 'district_admin') {
          const [neighbor] = await database.sql<
            { id: string }[]
          >`select id from districts where province_id = ${scope.provinceId} and id <> ${scope.districtId} limit 1`;
          await expect(
            service.getManagedRound(
              { ...scope, adminDistrictId: neighbor!.id },
              fixture.round.public_id,
              true,
            ),
          ).rejects.toMatchObject({ status: 403 });
        }
        await database.sql`update event_auctions set status = 'closed' where id = ${fixture.round.id}`;
        const revealed = await service.getManagedRound(scope, fixture.round.public_id, true);
        expect(revealed).not.toHaveProperty('sealedBidsHidden', true);
        expect(revealed).toMatchObject({ bids: [] });
      } finally {
        await cleanupFixture(fixture);
      }
    },
  );

  it('blocks insufficient registrations even when a super admin requests an override', async () => {
    const scope = await superAdminScope();
    const fixture = await sealedRoundFixture(scope);
    try {
      await service.reviewRound(scope, fixture.round.public_id, { decision: 'approve' });
      await expect(
        service.openRound(scope, fixture.round.public_id, { adminOverride: false }),
      ).rejects.toMatchObject({ status: 409 });

      await expect(
        service.openRound(scope, fixture.round.public_id, {
          adminOverride: true,
          reason: 'An override must not bypass the participant threshold.',
        }),
      ).rejects.toMatchObject({
        status: 409,
        response: { code: 'EVENT_HOSTING_INSUFFICIENT_REGISTRATIONS' },
      });

      const [audit] = await database.sql<{ count: number }[]>`
        select count(*)::int as count
        from admin_audit_events
        where action = 'hosting.round.registration_threshold_overridden'
          and target_public_id = ${fixture.round.public_id}
          and metadata->>'reason' = 'An override must not bypass the participant threshold.'
      `;
      expect(audit?.count).toBe(0);
    } finally {
      await cleanupFixture(fixture);
    }
  });
});
