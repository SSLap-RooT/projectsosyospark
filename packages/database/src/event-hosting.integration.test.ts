import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildDatabaseUrl, loadDatabaseEnv } from '@sosyospark/config';
import type { TransactionSql } from './client.js';
import { createDatabaseClient } from './client.js';
import { seedTurkiyeLocations } from './seed-locations.js';

const env = loadDatabaseEnv(process.env);
const client = createDatabaseClient({
  connectionString: buildDatabaseUrl(env),
  max: 1,
});

class IntentionalRollback extends Error {}

async function withRollback(work: (sql: TransactionSql) => Promise<void>) {
  try {
    await client.sql.begin(async (sql) => {
      await work(sql);
      throw new IntentionalRollback();
    });
  } catch (error) {
    if (!(error instanceof IntentionalRollback)) throw error;
  }
}

type HostingFixture = {
  category_id: string;
  province_id: string;
  district_id: string;
  actor_id: string;
  profile_id: string;
};

async function hostingFixture(sql: TransactionSql): Promise<HostingFixture> {
  const [location] = await sql<{ category_id: string; province_id: string; district_id: string }[]>`
    select ec.id as category_id, p.id as province_id, d.id as district_id
    from event_categories ec
    cross join lateral (select id from provinces order by id limit 1) p
    cross join lateral (select id from districts where province_id = p.id order by id limit 1) d
    order by ec.position, ec.id limit 1
  `;
  if (!location) throw new Error('EVENT_HOSTING_TEST_REQUIRES_LOCATION_FIXTURES');
  const email = `hosting-db-${crypto.randomUUID()}@example.test`;
  const [actor] = await sql<{ id: string }[]>`
    insert into users(email, normalized_email, status, account_kind)
    values (${email}, ${email}, 'active', 'business') returning id
  `;
  const [organization] = await sql<{ id: string }[]>`
    insert into organizations(type, legal_name, status, owner_user_id, approved_at)
    values ('business', 'Hosting database fixture', 'active', ${actor!.id}, now()) returning id
  `;
  const [profile] = await sql<{ id: string }[]>`
    insert into organization_profiles(organization_id, slug, display_name, description,
      province_id, district_id, address_text, status, approved_at, verified, max_capacity,
      has_internet, facilities_updated_at)
    values (${organization!.id}, ${`hosting-db-${crypto.randomUUID()}`}, 'Hosting fixture',
      'Isolated hosting database fixture', ${location.province_id}, ${location.district_id},
      'Fixture address', 'active', now(), true, 100, true, now()) returning id
  `;
  await sql`insert into organization_memberships(organization_id, user_id, role, status, approved_at)
    values (${organization!.id}, ${actor!.id}, 'owner', 'active', now())`;
  return { ...location, actor_id: actor!.id, profile_id: profile!.id };
}

async function directAssignmentFixture(sql: TransactionSql) {
  const event = await createHostingEvent(sql, { mode: 'direct_venue' });
  return { event_id: event.id, profile_id: event.profile_id, actor_id: event.actor_id };
}

async function createHostingEvent(
  sql: TransactionSql,
  params: {
    mode: 'direct_venue' | 'hosting_offers' | 'sealed_hosting_bid';
    startsAt?: string;
    endsAt?: string;
    fixture?: HostingFixture;
  },
) {
  // API suites intentionally leave assignments behind. Reusing their first
  // business/event can make an unrelated overlap guard mask the constraint under test.
  const fixture = params.fixture ?? (await hostingFixture(sql));
  const startsAt = params.startsAt ?? '2036-08-18T12:00:00.000Z';
  const endsAt = params.endsAt ?? '2036-08-18T15:00:00.000Z';
  const [event] = await sql<{ id: string; public_id: string }[]>`
    insert into events (
      slug, title, description, category_id, organizer_type, organizer_user_id,
      province_id, district_id, scope, status, hosting_mode, is_free, capacity,
      starts_at, ends_at, registration_deadline, venue_name
    ) values (
      ${`hosting-test-${crypto.randomUUID()}`}, 'Hosting lifecycle test',
      'Hosting lifecycle database integration fixture.', ${fixture.category_id},
      'platform_admin', ${fixture.actor_id}, ${fixture.province_id}, ${fixture.district_id},
      'district', 'draft', ${params.mode}, true, 30, ${startsAt}, ${endsAt},
      ${new Date(new Date(startsAt).getTime() - 86_400_000).toISOString()},
      ${params.mode === 'direct_venue' ? 'Test venue' : null}
    ) returning id, public_id
  `;
  if (!event) throw new Error('EVENT_HOSTING_TEST_EVENT_CREATE_FAILED');
  return { ...fixture, ...event };
}

async function createHostingBid(sql: TransactionSql) {
  const event = await createHostingEvent(sql, { mode: 'hosting_offers' });
  const [round] = await sql<{ id: string }[]>`
    insert into event_auctions(event_id, mode, province_id, district_id, scope,
      minimum_capacity, minimum_registration_count, opens_at, closes_at, created_by_user_id, status)
    values (${event.id}, 'hosting_offers', ${event.province_id}, ${event.district_id},
      'district', 20, 0, now() - interval '1 hour', now() + interval '1 hour', ${event.actor_id}, 'open')
    returning id
  `;
  const [bid] = await sql<{ id: string }[]>`
    insert into auction_bids(auction_id, organization_profile_id, submitted_by_user_id,
      amount_kurus, capacity_snapshot, amenity_snapshot_json)
    values (${round!.id}, ${event.profile_id}, ${event.actor_id}, null, 30, '{}'::jsonb) returning id
  `;
  return { id: bid!.id, event_id: event.id };
}

beforeAll(async () => {
  const [existing] = await client.sql<
    { present: boolean }[]
  >`select exists(select 1 from provinces) as present`;
  if (!existing?.present) await seedTurkiyeLocations(client);
}, 60000);

afterAll(async () => {
  await client.close();
});

describe('event hosting database foundation', () => {
  it('stores configurable thresholds as settings defaults', async () => {
    const settings = (
      await client.sql<
        {
          small_meeting_max: number;
          hosting_offers_max: number;
          sealed_bid_suggested_min: number;
          sealed_bid_min_registrations: number;
        }[]
      >`
        select small_meeting_max, hosting_offers_max, sealed_bid_suggested_min,
          sealed_bid_min_registrations
        from event_hosting_settings
        where id = true
      `
    )[0];

    expect(settings).toEqual({
      small_meeting_max: 9,
      hosting_offers_max: 24,
      sealed_bid_suggested_min: 25,
      sealed_bid_min_registrations: 25,
    });
  });

  it('does not derive hosting mode when participant counts change', async () => {
    await withRollback(async (sql) => {
      const fixture = await directAssignmentFixture(sql);
      const before = (
        await sql<{ hosting_mode: string }[]>`
          select hosting_mode from events where id = ${fixture.event_id}
        `
      )[0];
      await sql`
        update events
        set confirmed_count = confirmed_count + 1
        where id = ${fixture.event_id}
      `;
      const after = (
        await sql<{ hosting_mode: string }[]>`
          select hosting_mode from events where id = ${fixture.event_id}
        `
      )[0];
      expect(after?.hosting_mode).toBe(before?.hosting_mode);
    });
  });

  it('rejects duplicate offers from the same business in one hosting round', async () => {
    await expect(
      client.sql.begin(async (sql) => {
        // A completed API fixture may have a closed round. Create an open round
        // here so lifecycle validation cannot mask the uniqueness constraint.
        const event = await createHostingEvent(sql, { mode: 'hosting_offers' });
        const [round] = await sql<{ id: string }[]>`
          insert into event_auctions (
            event_id, mode, province_id, district_id, scope, minimum_capacity,
            minimum_registration_count, opens_at, closes_at, created_by_user_id, status
          ) values (
            ${event.id}, 'hosting_offers', ${event.province_id}, ${event.district_id},
            'district', 20, 0, now() - interval '1 hour', now() + interval '1 hour',
            ${event.actor_id}, 'open'
          ) returning id
        `;
        if (!round) throw new Error('EVENT_HOSTING_TEST_ROUND_CREATE_FAILED');
        const [bid] = await sql<{ id: string }[]>`
          insert into auction_bids (
            auction_id, organization_profile_id, submitted_by_user_id,
            amount_kurus, capacity_snapshot, amenity_snapshot_json
          ) values (${round.id}, ${event.profile_id}, ${event.actor_id}, null, 30, '{}'::jsonb)
          returning id
        `;
        if (!bid) throw new Error('EVENT_HOSTING_TEST_BID_CREATE_FAILED');
        await sql`
          insert into auction_bids (
            auction_id,
            organization_profile_id,
            submitted_by_user_id,
            amount_kurus,
            capacity_snapshot,
            amenity_snapshot_json
          )
          select auction_id, organization_profile_id, submitted_by_user_id, amount_kurus,
            capacity_snapshot, amenity_snapshot_json
          from auction_bids
          where id = ${bid.id}
        `;
      }),
    ).rejects.toMatchObject({ code: '23505', constraint_name: 'auction_bids_round_profile_uidx' });
  });

  it('rejects negative offer amounts and non-positive reserved capacity', async () => {
    for (const invalid of ['amount', 'capacity']) {
      await expect(
        client.sql.begin(async (sql) => {
          const bid = await createHostingBid(sql);
          if (invalid === 'amount')
            await sql`update auction_bids set amount_kurus = -1 where id = ${bid.id}`;
          else await sql`update auction_bids set capacity_snapshot = 0 where id = ${bid.id}`;
        }),
      ).rejects.toMatchObject({ code: '23514' });
    }
  });

  it('rejects an offer event that differs from its hosting round event', async () => {
    await expect(
      client.sql.begin(async (sql) => {
        const bid = await createHostingBid(sql);
        const other = await createHostingEvent(sql, { mode: 'hosting_offers' });
        await sql`update auction_bids set event_id = ${other.id} where id = ${bid.id}`;
      }),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('allows only one active official host assignment per event', async () => {
    await expect(
      client.sql.begin(async (sql) => {
        const fixture = await directAssignmentFixture(sql);
        await sql`
          insert into event_host_assignments (
            event_id, organization_profile_id, assigned_by_user_id,
            reserved_capacity_snapshot, official_venue_snapshot
          ) values (
            ${fixture.event_id}, ${fixture.profile_id}, ${fixture.actor_id},
            10, ${JSON.stringify({ venueName: 'Snapshot venue' })}::jsonb
          )
        `;
        await sql`
          insert into event_host_assignments (
            event_id, organization_profile_id, assigned_by_user_id,
            reserved_capacity_snapshot, official_venue_snapshot
          ) values (
            ${fixture.event_id}, ${fixture.profile_id}, ${fixture.actor_id},
            10, ${JSON.stringify({ venueName: 'Second venue' })}::jsonb
          )
        `;
      }),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('preserves the official venue and offer terms as immutable assignment snapshots', async () => {
    await expect(
      client.sql.begin(async (sql) => {
        const fixture = await directAssignmentFixture(sql);
        const assignment = (
          await sql<{ id: string }[]>`
            insert into event_host_assignments (
              event_id, organization_profile_id, assigned_by_user_id,
              reserved_capacity_snapshot, official_venue_snapshot,
              relevant_offer_terms_snapshot
            ) values (
              ${fixture.event_id}, ${fixture.profile_id}, ${fixture.actor_id},
              10, ${JSON.stringify({ venueName: 'Original venue' })}::jsonb,
              ${JSON.stringify({ benefit: 'Original benefit' })}::jsonb
            )
            returning id
          `
        )[0];
        await sql`
          update event_host_assignments
          set official_venue_snapshot = ${JSON.stringify({ venueName: 'Changed venue' })}::jsonb
          where id = ${assignment?.id ?? null}
        `;
      }),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('rejects fake PAID state without a posted ledger transaction', async () => {
    await expect(
      client.sql.begin(async (sql) => {
        const fixture = await directAssignmentFixture(sql);
        await sql`
          insert into event_host_assignments (
            event_id, organization_profile_id, assigned_by_user_id,
            financial_bid_amount_kurus, reserved_capacity_snapshot,
            official_venue_snapshot, payment_state
          ) values (
            ${fixture.event_id}, ${fixture.profile_id}, ${fixture.actor_id},
            1000, 10, ${JSON.stringify({ venueName: 'Paid venue' })}::jsonb, 'paid'
          )
        `;
      }),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('rejects an official assignment sourced from a non-winning offer', async () => {
    await expect(
      client.sql.begin(async (sql) => {
        const bid = await createHostingBid(sql);
        const [offer] = await sql<
          {
            event_id: string;
            auction_id: string;
            bid_id: string;
            organization_profile_id: string;
            submitted_by_user_id: string;
            amount_kurus: string | null;
            capacity_snapshot: number;
            participant_benefit: string | null;
            required_facilities: Record<string, unknown>;
            offer_terms_json: Record<string, unknown>;
          }[]
        >`
        select b.event_id, b.auction_id, b.id as bid_id, b.organization_profile_id,
          b.submitted_by_user_id, b.amount_kurus, b.capacity_snapshot,
          b.participant_benefit, a.required_facilities, b.offer_terms_json
        from auction_bids b join event_auctions a on a.id = b.auction_id where b.id = ${bid.id}
      `;
        if (!offer) throw new Error('EVENT_HOSTING_TEST_OFFER_CREATE_FAILED');
        await sql`
          insert into event_host_assignments (
            event_id, organization_profile_id, hosting_round_id, source_offer_id,
            assigned_by_user_id, financial_bid_amount_kurus,
            participant_benefit_snapshot, reserved_capacity_snapshot,
            required_facilities_snapshot, official_venue_snapshot,
            relevant_offer_terms_snapshot, payment_state
          ) values (
            ${offer.event_id}, ${offer.organization_profile_id}, ${offer.auction_id}, ${offer.bid_id},
            ${offer.submitted_by_user_id}, ${offer.amount_kurus},
            ${offer.participant_benefit}, ${offer.capacity_snapshot},
            ${JSON.stringify(offer.required_facilities)}::jsonb,
            ${JSON.stringify({ venueName: 'Candidate venue' })}::jsonb,
            ${JSON.stringify(offer.offer_terms_json)}::jsonb,
            ${Number(offer.amount_kurus ?? 0) > 0 ? 'payment_pending' : 'not_required'}
          )
        `;
      }),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('cancels an unawarded round and stales offers on material event change', async () => {
    await withRollback(async (sql) => {
      const event = await createHostingEvent(sql, { mode: 'hosting_offers' });
      const [round] = await sql<{ id: string }[]>`
        insert into event_auctions (
          event_id, mode, province_id, district_id, scope, minimum_capacity,
          minimum_registration_count, opens_at, closes_at, created_by_user_id
        ) values (
          ${event.id}, 'hosting_offers', ${event.province_id}, ${event.district_id},
          'district', 20, 0, '2036-08-01T00:00:00Z', '2036-08-10T00:00:00Z',
          ${event.actor_id}
        ) returning id
      `;
      if (!round) throw new Error('EVENT_HOSTING_TEST_ROUND_CREATE_FAILED');
      await sql`update events set capacity = 31 where id = ${event.id}`;
      const [state] = await sql<{ status: string; cancellation_reason: string | null }[]>`
        select status, cancellation_reason from event_auctions where id = ${round.id}
      `;
      expect(state).toEqual({ status: 'cancelled', cancellation_reason: 'event_material_change' });
    });
  });

  it('invalidates an awarded direct assignment on material event change', async () => {
    await withRollback(async (sql) => {
      const event = await createHostingEvent(sql, { mode: 'direct_venue' });
      const [assignment] = await sql<{ id: string }[]>`
        insert into event_host_assignments (
          event_id, organization_profile_id, assigned_by_user_id,
          reserved_capacity_snapshot, official_venue_snapshot
        ) values (
          ${event.id}, ${event.profile_id}, ${event.actor_id}, 30,
          ${JSON.stringify({ venueName: 'Material change venue' })}::jsonb
        ) returning id
      `;
      await sql`
        update events
        set starts_at = starts_at + interval '1 hour', ends_at = ends_at + interval '1 hour'
        where id = ${event.id}
      `;
      const [state] = await sql<{ status: string; cancellation_reason: string | null }[]>`
        select status, cancellation_reason from event_host_assignments
        where id = ${assignment?.id ?? null}
      `;
      expect(state).toEqual({
        status: 'cancelled',
        cancellation_reason: 'event_material_change_requires_admin_reevaluation',
      });
    });
  });

  it('keeps independent fixtures free from unrelated overlapping assignments', async () => {
    await withRollback(async (sql) => {
      const first = await createHostingEvent(sql, { mode: 'direct_venue' });
      const second = await createHostingEvent(sql, { mode: 'direct_venue' });
      expect(second.profile_id).not.toBe(first.profile_id);
      for (const event of [first, second]) {
        await sql`insert into event_host_assignments(event_id, organization_profile_id,
          assigned_by_user_id, reserved_capacity_snapshot, official_venue_snapshot)
          values (${event.id}, ${event.profile_id}, ${event.actor_id}, 30,
            ${JSON.stringify({ venueName: 'Independent venue' })}::jsonb)`;
      }
      const rows =
        await sql`select id from event_host_assignments where event_id in (${first.id},${second.id}) and status = 'active'`;
      expect(rows).toHaveLength(2);
    });
  });

  it('rejects overlapping official hosting for the same business', async () => {
    await expect(
      client.sql.begin(async (sql) => {
        const first = await createHostingEvent(sql, { mode: 'direct_venue' });
        const second = await createHostingEvent(sql, { mode: 'direct_venue', fixture: first });
        await sql`
          insert into event_host_assignments (
            event_id, organization_profile_id, assigned_by_user_id,
            reserved_capacity_snapshot, official_venue_snapshot
          ) values (
            ${first.id}, ${first.profile_id}, ${first.actor_id}, 30,
            ${JSON.stringify({ venueName: 'First overlap venue' })}::jsonb
          )
        `;
        await sql`
          insert into event_host_assignments (
            event_id, organization_profile_id, assigned_by_user_id,
            reserved_capacity_snapshot, official_venue_snapshot
          ) values (
            ${second.id}, ${second.profile_id}, ${second.actor_id}, 30,
            ${JSON.stringify({ venueName: 'Second overlap venue' })}::jsonb
          )
        `;
      }),
    ).rejects.toMatchObject({ code: '23P01' });
  });

  it('requires cancel/reopen before changing requirements on an opened round', async () => {
    await expect(
      client.sql.begin(async (sql) => {
        const event = await createHostingEvent(sql, { mode: 'hosting_offers' });
        const [round] = await sql<{ id: string }[]>`
          insert into event_auctions (
            event_id, mode, province_id, district_id, scope, minimum_capacity,
            minimum_registration_count, opens_at, closes_at, created_by_user_id, status
          ) values (
            ${event.id}, 'hosting_offers', ${event.province_id}, ${event.district_id},
            'district', 20, 0, '2036-08-01T00:00:00Z', '2036-08-10T00:00:00Z',
            ${event.actor_id}, 'open'
          ) returning id
        `;
        await sql`
          update event_auctions set required_facilities = '{"hasInternet":true}'::jsonb
          where id = ${round?.id ?? null}
        `;
      }),
    ).rejects.toMatchObject({ code: '23514' });
  });

  it('invalidates an assignment when the selected business later becomes ineligible', async () => {
    await withRollback(async (sql) => {
      const event = await createHostingEvent(sql, { mode: 'direct_venue' });
      await sql`
        update organization_profiles
        set verified = true, status = 'active', max_capacity = 60
        where id = ${event.profile_id}
      `;
      const [assignment] = await sql<{ id: string }[]>`
        insert into event_host_assignments (
          event_id, organization_profile_id, assigned_by_user_id,
          reserved_capacity_snapshot, official_venue_snapshot
        ) values (
          ${event.id}, ${event.profile_id}, ${event.actor_id}, 30,
          ${JSON.stringify({ venueName: 'Eligibility venue' })}::jsonb
        ) returning id
      `;
      await sql`
        update organization_profiles set max_capacity = 20 where id = ${event.profile_id}
      `;
      const [state] = await sql<{ status: string; cancellation_reason: string | null }[]>`
        select status, cancellation_reason from event_host_assignments
        where id = ${assignment?.id ?? null}
      `;
      expect(state).toEqual({
        status: 'cancelled',
        cancellation_reason: 'business_became_ineligible_requires_admin_reevaluation',
      });
    });
  });
});
