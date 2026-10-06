import { randomUUID } from 'node:crypto';
import type { DatabaseClient } from '@sosyospark/database';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { FinancialLedgerService } from '../finance/finance.service.js';
import { createAdBannerDerivatives } from '../posts/image-derivatives.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import {
  DEMO_BUSINESSES,
  DEMO_CHAT,
  DEMO_EVENTS,
  DEMO_FRIENDSHIPS,
  DEMO_GROUPS,
  DEMO_PASSWORD,
  DEMO_POSTS,
  DEMO_SAVES,
  DEMO_SHOWCASE_CONVERSATIONS,
  DEMO_SHOWCASE_ITEMS,
  DEMO_STORIES,
  DEMO_USERS,
  DEMO_AUCTION_BID_KURUS,
  DEMO_AUCTION_TITLE,
  SURVEY_PROFILE_LABELS,
  type DemoLocationKey,
  type DemoUserDef,
} from './demo-catalog.js';
import { DemoSession } from './demo-http.js';
import { DEMO_BUSINESS_EMAIL, DEMO_BUSINESS_PASSWORD } from './demo-namespace.js';
import {
  DEMO_AD_IMAGE,
  DEMO_AVATAR,
  DEMO_COVER,
  DEMO_LOGO,
  DEMO_PDF,
  DEMO_POST_IMAGE,
  DEMO_STORY_IMAGE,
} from './demo-media.js';
import { ensureOperatorAccounts, type DemoOperatorSeedResult } from './demo-operator-seed.js';
import { verifyDemoEmail } from './demo-verification.js';

const CHAT_COOLDOWN_MS = 5200;

export interface DemoSeedSummary {
  users: Array<{ key: string; email: string; username: string; created: boolean }>;
  groups: string[];
  events: string[];
  businesses: string[];
  campaigns: string[];
  ads: string[];
  auctions: string[];
  posts: number;
  comments: number;
  chatMessages: number;
  stories: number;
  operators: DemoOperatorSeedResult[];
}

type SeedUser = {
  def: DemoUserDef;
  session: DemoSession;
  userId: string;
  created: boolean;
};

type LocationIds = Record<DemoLocationKey, { provinceId: string; districtId: string }>;

export async function seedDemoContent(params: {
  app: INestApplication;
  db: DatabaseClient;
}): Promise<DemoSeedSummary> {
  const { app, db } = params;
  await seedTurkiyeLocations(db);
  const locations = await resolveLocations(db);
  const users = new Map<string, SeedUser>();

  for (const def of DEMO_USERS) {
    users.set(def.key, await ensureUser(app, db, def, locations[def.location]));
  }

  const seedop = users.get('seedop');
  if (!seedop) {
    throw new Error('Demo seed operator was not created');
  }

  await ensureFriendships(users);
  const groups = await ensureGroups(db, users, seedop);
  const events = await ensureEvents(db, users, seedop, groups);
  const posts = await ensurePosts(db, users, groups, events);
  const chatMessages = await ensureChat(db, users, groups);
  const businesses = await ensureBusinesses(app, db, users, seedop, locations['amasya-merkez']);
  const operators = await ensureOperatorAccounts({
    app,
    db,
    seedop: seedop.session,
    location: locations['amasya-merkez'],
  });
  const auctions = await ensureDemoAuction(app, db, seedop, events);
  const stories = await ensureStories(db, users);
  await ensureShowcase(db, users, locations);
  await ensureSaves(users, groups, events, posts);

  return {
    users: [...users.values()]
      .filter((user) => !user.def.seedOperator)
      .map((user) => ({
        key: user.def.key,
        email: user.def.email,
        username: user.def.username,
        created: user.created,
      })),
    groups: [...groups.values()].map((group) => group.name),
    events: [...events.values()].map((event) => event.title),
    businesses: businesses.names,
    campaigns: businesses.campaigns,
    ads: businesses.ads,
    auctions,
    posts: posts.size,
    comments: DEMO_POSTS.reduce((sum, post) => sum + post.comments.length, 0),
    chatMessages,
    stories,
    operators,
  };
}

async function resolveLocations(db: DatabaseClient): Promise<LocationIds> {
  const rows = await db.sql<
    { province_id: string; province_slug: string; district_id: string; district_slug: string }[]
  >`
    select p.id as province_id, p.slug as province_slug, d.id as district_id, d.slug as district_slug
    from provinces p
    join districts d on d.province_id = p.id
    where (p.slug = 'amasya' and d.slug in ('merkez', 'suluova'))
       or (p.slug = 'tokat' and d.slug = 'merkez')
  `;
  const found: Partial<LocationIds> = {};
  for (const row of rows) {
    if (row.province_slug === 'amasya' && row.district_slug === 'merkez') {
      found['amasya-merkez'] = { provinceId: row.province_id, districtId: row.district_id };
    }
    if (row.province_slug === 'amasya' && row.district_slug === 'suluova') {
      found['amasya-suluova'] = { provinceId: row.province_id, districtId: row.district_id };
    }
    if (row.province_slug === 'tokat' && row.district_slug === 'merkez') {
      found['tokat-merkez'] = { provinceId: row.province_id, districtId: row.district_id };
    }
  }
  if (!found['amasya-merkez'] || !found['amasya-suluova'] || !found['tokat-merkez']) {
    throw new Error('Required demo locations were not seeded');
  }
  return found as LocationIds;
}

async function ensureUser(
  app: INestApplication,
  db: DatabaseClient,
  def: DemoUserDef,
  location: { provinceId: string; districtId: string },
): Promise<SeedUser> {
  const session = new DemoSession(request.agent(app.getHttpServer()));
  const existing = (
    await db.sql<{ id: string }[]>`
      select id from users where normalized_email = ${def.email.toLowerCase()} limit 1
    `
  )[0];

  let userId: string;
  let created = false;
  if (existing) {
    await verifyDemoEmail(db, def.email);
    const login = await session.json<{ user: { id: string } }>('post', '/api/v1/auth/login', {
      body: { email: def.email, password: DEMO_PASSWORD },
      expected: [200, 201],
    });
    userId = login.body.user.id;
    const currentLocation = await session.json<{
      hasLocation?: boolean;
      location?: { provinceId?: string } | null;
    }>('get', '/api/v1/profile/location', { expected: 200 });
    if (!currentLocation.body.hasLocation) {
      await session.json('post', '/api/v1/profile/location', {
        body: { provinceId: location.provinceId, districtId: location.districtId },
        expected: [200, 201],
      });
    }
  } else {
    await session.json('post', '/api/v1/auth/register', {
      body: {
        email: def.email,
        phone: '+905551112233',
        password: DEMO_PASSWORD,
        username: def.username,
        firstName: def.firstName,
        lastName: def.lastName,
        birthDate: def.birthDate,
        hideLastName: false,
        termsAccepted: true,
        privacyAccepted: true,
      },
      expected: 201,
    });
    await verifyDemoEmail(db, def.email);
    const login = await session.json<{ user: { id: string } }>('post', '/api/v1/auth/login', {
      body: { email: def.email, password: DEMO_PASSWORD },
      expected: 200,
    });
    userId = login.body.user.id;
    created = true;
    await session.json('post', '/api/v1/profile/location', {
      body: { provinceId: location.provinceId, districtId: location.districtId },
      expected: [200, 201],
    });
  }

  await session.json('patch', '/api/v1/profile/me', {
    body: { firstName: def.firstName, lastName: def.lastName, bio: def.bio },
    expected: [200, 201],
  });
  await session.binary('post', '/api/v1/profile/avatar', DEMO_AVATAR, 'image/png', {
    expected: [200, 201],
  });
  await ensureSurvey(session, def);
  if (def.seedOperator) {
    const assigned = (
      await db.sql<{ id: string }[]>`
        select id from platform_role_assignments
        where user_id = ${userId} and role = 'super_admin' and active = true
        limit 1
      `
    )[0];
    if (!assigned) {
      await db.sql`
        insert into platform_role_assignments (user_id, role, province_id, district_id, active)
        values (${userId}, 'super_admin', null, null, true)
      `;
    }
  }
  return { def, session, userId, created };
}

async function ensureSurvey(session: DemoSession, def: DemoUserDef) {
  const survey = await session.json<{
    completed: boolean;
    questions: Array<{
      publicId: string;
      slug: string;
      required: boolean;
      options: Array<{ publicId: string; label: string }>;
    }>;
  }>('get', '/api/v1/survey', { expected: 200 });
  if (survey.body.completed || def.seedOperator) {
    return;
  }
  const wanted = SURVEY_PROFILE_LABELS[def.survey];
  const answers = survey.body.questions.flatMap((question) => {
    const labels = wanted[question.slug] ?? [];
    const optionPublicIds = question.options
      .filter((option) => labels.includes(option.label))
      .map((option) => option.publicId);
    if (optionPublicIds.length === 0 && question.required) {
      return [
        { questionPublicId: question.publicId, optionPublicIds: [question.options[0]!.publicId] },
      ];
    }
    return optionPublicIds.length > 0
      ? [{ questionPublicId: question.publicId, optionPublicIds }]
      : [];
  });
  if (answers.length === 0) {
    return;
  }
  await session.json('post', '/api/v1/survey/answers', {
    body: { answers },
    expected: [200, 201],
  });
}

async function ensureFriendships(users: Map<string, SeedUser>) {
  for (const [leftKey, rightKey] of DEMO_FRIENDSHIPS) {
    const left = users.get(leftKey);
    const right = users.get(rightKey);
    if (!left || !right) continue;
    const sent = await left.session.json<{ request?: { publicId: string } }>(
      'post',
      `/api/v1/users/${right.def.username}/friend-request`,
      { expected: [200, 201, 409] },
    );
    const publicId = sent.body.request?.publicId;
    if (publicId) {
      await right.session.json('post', `/api/v1/friend-requests/${publicId}/accept`, {
        expected: [200, 201, 409],
      });
    }
  }
}

async function ensureGroups(db: DatabaseClient, users: Map<string, SeedUser>, seedop: SeedUser) {
  const groups = new Map<string, { slug: string; publicId: string; name: string }>();
  for (const def of DEMO_GROUPS) {
    const owner = users.get(def.owner);
    if (!owner) continue;
    const existing = (
      await db.sql<{ slug: string; public_id: string }[]>`
        select g.slug, g.public_id
        from groups g
        join group_memberships gm
          on gm.group_id = g.id and gm.role = 'owner' and gm.status = 'active'
        where gm.user_id = ${owner.userId} and g.name = ${def.name}
        limit 1
      `
    )[0];
    let slug = existing?.slug;
    let publicId = existing?.public_id;
    if (!existing) {
      const created = await owner.session.json<{ group: { slug: string; publicId: string } }>(
        'post',
        '/api/v1/groups',
        {
          body: {
            name: def.name,
            description: def.description,
            categorySlug: def.categorySlug,
            scope: 'district',
          },
          expected: 201,
        },
      );
      slug = created.body.group.slug;
      publicId = created.body.group.publicId;
      await owner.session.json('post', `/api/v1/groups/${slug}/submit`, { expected: [200, 201] });
      await seedop.session.json('post', `/api/v1/admin/groups/${publicId}/approve`, {
        body: {},
        expected: [200, 201],
      });
    }
    if (!slug || !publicId) continue;
    await owner.session.binary('post', `/api/v1/groups/${slug}/avatar`, DEMO_AVATAR, 'image/png', {
      expected: [200, 201],
    });
    await owner.session.binary('post', `/api/v1/groups/${slug}/cover`, DEMO_COVER, 'image/png', {
      expected: [200, 201],
    });
    for (const memberKey of def.members) {
      const member = users.get(memberKey);
      if (!member) continue;
      await member.session.json('post', `/api/v1/groups/${slug}/join`, {
        expected: [200, 201, 409],
      });
    }
    if (def.admin) {
      const adminUser = users.get(def.admin);
      if (adminUser) {
        await owner.session.json(
          'patch',
          `/api/v1/groups/${slug}/members/${adminUser.def.username}/role`,
          {
            body: { role: 'admin' },
            expected: [200, 201],
          },
        );
      }
    }
    if (def.moderator) {
      const moderator = users.get(def.moderator);
      if (moderator) {
        await owner.session.json(
          'patch',
          `/api/v1/groups/${slug}/members/${moderator.def.username}/role`,
          { body: { role: 'moderator' }, expected: [200, 201] },
        );
      }
    }
    if (def.chat) {
      await owner.session.json('post', `/api/v1/groups/${slug}/channels`, {
        body: { slug: 'etkinlik', topic: 'Etkinlik konuşmaları' },
        expected: [200, 201, 409],
      });
    }
    groups.set(def.key, { slug, publicId, name: def.name });
  }
  return groups;
}

async function ensureEvents(
  db: DatabaseClient,
  users: Map<string, SeedUser>,
  seedop: SeedUser,
  groups: Map<string, { slug: string; publicId: string; name: string }>,
) {
  const events = new Map<string, { slug: string; publicId: string; title: string }>();
  for (const def of DEMO_EVENTS) {
    const organizer = users.get(def.organizer);
    if (!organizer) continue;
    const existing = (
      await db.sql<{ slug: string; public_id: string }[]>`
        select slug, public_id from events
        where organizer_user_id = ${organizer.userId} and title = ${def.title}
        limit 1
      `
    )[0];
    let slug = existing?.slug;
    let publicId = existing?.public_id;
    if (!existing) {
      const start = new Date();
      start.setUTCDate(start.getUTCDate() + Math.max(def.offsetDays, 3));
      start.setUTCHours(10, 0, 0, 0);
      const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
      const deadline = new Date(start.getTime() - 60 * 60 * 1000);
      const created = await organizer.session.json<{ event: { slug: string; publicId: string } }>(
        'post',
        '/api/v1/events',
        {
          body: {
            title: def.title,
            description: def.description,
            categorySlug: def.categorySlug,
            organizerType: def.group ? 'group' : 'user',
            ...(def.group ? { groupSlug: groups.get(def.group)?.slug } : {}),
            scope: 'district',
            capacity: 40,
            startsAt: start.toISOString(),
            endsAt: end.toISOString(),
            registrationDeadline: deadline.toISOString(),
            venueName: def.venueName,
            addressText: def.addressText,
            publicParticipantList: true,
          },
          expected: 201,
        },
      );
      slug = created.body.event.slug;
      publicId = created.body.event.publicId;
      await organizer.session.json('post', `/api/v1/events/${slug}/submit`, {
        expected: [200, 201],
      });
      await seedop.session.json('post', `/api/v1/admin/events/${publicId}/approve`, {
        body: {},
        expected: [200, 201],
      });
    }
    if (!slug || !publicId) continue;
    const current = (
      await db.sql<{ status: string }[]>`
        select status from events where public_id = ${publicId} limit 1
      `
    )[0];
    if (current?.status === 'completed') {
      events.set(def.key, { slug, publicId, title: def.title });
      continue;
    }
    for (const participantKey of def.participants) {
      const participant = users.get(participantKey);
      if (!participant) continue;
      await participant.session.json('post', `/api/v1/events/${slug}/join`, {
        expected: [200, 201, 409],
      });
    }
    if (def.timing === 'past') {
      await setEventWindow(db, publicId, -20, 40);
      for (const key of [...def.selfPresent, ...def.verified]) {
        const participant = users.get(key);
        if (!participant) continue;
        await participant.session.json('post', `/api/v1/events/${slug}/present`, {
          expected: [200, 201, 409],
        });
      }
      if (def.verified.length > 0) {
        const opened = await organizer.session.json<{ code?: string }>(
          'post',
          `/api/v1/events/${slug}/attendance-code`,
          { expected: [200, 201] },
        );
        if (opened.body.code) {
          for (const key of def.verified) {
            const participant = users.get(key);
            if (!participant) continue;
            await participant.session.json('post', `/api/v1/events/${slug}/verify-code`, {
              body: { code: opened.body.code },
              expected: [200, 201],
            });
          }
        }
      }
      await setEventWindow(db, publicId, def.offsetDays * 24 * 60, def.offsetDays * 24 * 60 + 120);
      await seedop.session.json('post', `/api/v1/admin/events/${publicId}/complete`, {
        body: {},
        expected: [200, 201, 409],
      });
    } else {
      const start = new Date();
      start.setUTCDate(start.getUTCDate() + def.offsetDays);
      start.setUTCHours(10, 0, 0, 0);
      await setEventWindow(db, publicId, minutesFromNow(start), minutesFromNow(start) + 120);
    }
    events.set(def.key, { slug, publicId, title: def.title });
  }
  return events;
}

async function setEventWindow(
  db: DatabaseClient,
  publicId: string,
  startsOffsetMinutes: number,
  endsOffsetMinutes: number,
) {
  await db.sql`
    update events
    set starts_at = current_timestamp + (${startsOffsetMinutes}::int * interval '1 minute'),
        ends_at = current_timestamp + (${endsOffsetMinutes}::int * interval '1 minute'),
        registration_deadline = current_timestamp + (${Math.min(startsOffsetMinutes, -1)}::int * interval '1 minute'),
        updated_at = current_timestamp
    where public_id = ${publicId}
  `;
}

function minutesFromNow(date: Date): number {
  return Math.round((date.getTime() - Date.now()) / 60000);
}

async function ensurePosts(
  db: DatabaseClient,
  users: Map<string, SeedUser>,
  groups: Map<string, { slug: string; publicId: string; name: string }>,
  events: Map<string, { slug: string; publicId: string; title: string }>,
) {
  const posts = new Map<string, { publicId: string; author: string }>();
  for (const def of DEMO_POSTS) {
    const author = users.get(def.author);
    if (!author) continue;
    const existing = (
      await db.sql<{ public_id: string }[]>`
        select public_id from posts
        where author_user_id = ${author.userId}
          and body = ${def.body ?? null}
          and status = 'published'
        limit 1
      `
    )[0];
    let publicId = existing?.public_id;
    if (publicId) {
      await db.sql`
        update posts
        set show_in_feed = true
        where public_id = ${publicId}
      `;
    } else {
      if (def.kind === 'group' && def.group) {
        const group = groups.get(def.group);
        if (!group) continue;
        const created = await author.session.json<{ post: { publicId: string } }>(
          'post',
          `/api/v1/groups/${group.slug}/posts`,
          {
            body: { scope: def.scope ?? 'district', body: def.body },
            expected: 201,
          },
        );
        publicId = created.body.post.publicId;
      } else if (def.kind === 'repost' && def.repostOf) {
        const original = posts.get(def.repostOf);
        if (!original) continue;
        const eventList = [...events.values()].filter(
          (e) => !e.slug.includes('boraboy') && !e.slug.includes('sohbet'),
        );
        const eventIndex = posts.size % (eventList.length || 1);
        const validEvent = eventList[eventIndex] || [...events.values()][0];
        if (validEvent) {
          const eventRow = (
            await db.sql<{ id: string }[]>`
              select id from events where public_id = ${validEvent.publicId} limit 1
            `
          )[0];
          if (eventRow) {
            const partRow =
              (
                await db.sql<{ id: string }[]>`
                  insert into event_participations (
                    event_id, user_id, status, joined_at, confirmed_at, checked_in_at
                  )
                  values (
                    ${eventRow.id}, ${author.userId}, 'checked_in', now() - interval '1 hour', now() - interval '1 hour', now() - interval '30 minutes'
                  )
                  on conflict do nothing
                  returning id
                `
              )[0] ||
              (
                await db.sql<{ id: string }[]>`
                  select id from event_participations where event_id = ${eventRow.id} and user_id = ${author.userId} limit 1
                `
              )[0];

            if (partRow) {
              await db.sql`
                insert into event_check_ins (
                  event_id, participation_id, checked_in_by_user_id, checked_in_at, attendance_level, verification_source, self_present_at
                )
                values (
                  ${eventRow.id}, ${partRow.id}, ${author.userId}, now() - interval '30 minutes', 'self_present', 'none', now() - interval '30 minutes'
                )
                on conflict do nothing
              `;
            }
          }
        }
        const created = await author.session.json<{ post: { publicId: string } }>(
          'post',
          '/api/v1/posts',
          {
            body: {
              scope: def.scope ?? 'district',
              visibility: def.visibility ?? 'same_city',
              eventPublicId: validEvent?.publicId,
              showInFeed: true,
              body: def.body,
              repostOfPublicId: original.publicId,
            },
            expected: 201,
          },
        );
        publicId = created.body.post.publicId;
      } else {
        const mediaTokens: string[] = [];
        if (def.kind === 'photo') {
          const uploaded = await author.session.binary(
            'post',
            '/api/v1/posts/media',
            DEMO_POST_IMAGE,
            'image/png',
            { expected: 201 },
          );
          const token = (uploaded.body as { mediaToken?: string }).mediaToken;
          if (token) mediaTokens.push(token);
        }
        const eventList = [...events.values()].filter(
          (e) => !e.slug.includes('boraboy') && !e.slug.includes('sohbet'),
        );
        const eventIndex = posts.size % (eventList.length || 1);
        const validEvent = eventList[eventIndex] || [...events.values()][0];
        if (validEvent) {
          const eventRow = (
            await db.sql<{ id: string }[]>`
              select id from events where public_id = ${validEvent.publicId} limit 1
            `
          )[0];
          if (eventRow) {
            const partRow =
              (
                await db.sql<{ id: string }[]>`
                  insert into event_participations (
                    event_id, user_id, status, joined_at, confirmed_at, checked_in_at
                  )
                  values (
                    ${eventRow.id}, ${author.userId}, 'checked_in', now() - interval '1 hour', now() - interval '1 hour', now() - interval '30 minutes'
                  )
                  on conflict do nothing
                  returning id
                `
              )[0] ||
              (
                await db.sql<{ id: string }[]>`
                  select id from event_participations where event_id = ${eventRow.id} and user_id = ${author.userId} limit 1
                `
              )[0];

            if (partRow) {
              await db.sql`
                insert into event_check_ins (
                  event_id, participation_id, checked_in_by_user_id, checked_in_at, attendance_level, verification_source, self_present_at
                )
                values (
                  ${eventRow.id}, ${partRow.id}, ${author.userId}, now() - interval '30 minutes', 'self_present', 'none', now() - interval '30 minutes'
                )
                on conflict do nothing
              `;
            }
          }
        }
        const created = await author.session.json<{ post: { publicId: string } }>(
          'post',
          '/api/v1/posts',
          {
            body: {
              scope: def.scope ?? 'district',
              visibility: def.visibility ?? 'same_city',
              eventPublicId: validEvent?.publicId,
              showInFeed: true,
              body: def.body,
              mediaTokens,
              ...(def.poll ? { poll: def.poll } : {}),
            },
            expected: 201,
          },
        );
        publicId = created.body.post.publicId;
      }
    }
    if (!publicId) continue;
    posts.set(def.key, { publicId, author: def.author });
    for (const likerKey of def.likes) {
      const liker = users.get(likerKey);
      if (!liker) continue;
      await liker.session.json('post', `/api/v1/posts/${publicId}/like`, {
        expected: [200, 201, 404, 409],
      });
    }
    const existingComments = await author.session.json<{
      comments: Array<{ body: string | null }>;
    }>('get', `/api/v1/posts/${publicId}/comments`, { expected: 200 });
    const have = new Set((existingComments.body.comments ?? []).map((item) => item.body ?? ''));
    for (const comment of def.comments) {
      if (have.has(comment.body)) continue;
      const commenter = users.get(comment.author);
      if (!commenter) continue;
      await commenter.session.json('post', `/api/v1/posts/${publicId}/comments`, {
        body: { body: comment.body },
        expected: [200, 201, 404],
      });
    }
    if (def.poll && def.votes) {
      const detail = await author.session.json<{
        post: { poll?: { options: Array<{ publicId: string }> } };
      }>('get', `/api/v1/posts/${publicId}`, { expected: 200 });
      const options = detail.body.post.poll?.options ?? [];
      for (const vote of def.votes) {
        const voter = users.get(vote.author);
        const option = options[vote.optionIndex];
        if (!voter || !option) continue;
        await voter.session.json('post', `/api/v1/posts/${publicId}/poll-vote`, {
          body: { optionPublicId: option.publicId },
          expected: [200, 201, 409],
        });
      }
    }
  }
  return posts;
}

async function ensureChat(
  db: DatabaseClient,
  users: Map<string, SeedUser>,
  groups: Map<string, { slug: string; publicId: string; name: string }>,
) {
  const lastSent = new Map<string, number>();
  let created = 0;
  for (const message of DEMO_CHAT) {
    const group = groups.get(message.group);
    const sender = users.get(message.sender);
    if (!group || !sender) continue;
    const existing = (
      await db.sql<{ id: string }[]>`
        select m.id
        from group_channel_messages m
        join group_channels c on c.id = m.channel_id
        join groups g on g.id = c.group_id
        where g.slug = ${group.slug}
          and c.slug = ${message.channel}
          and m.sender_user_id = ${sender.userId}
          and m.body = ${message.body}
          and m.deleted_at is null
        limit 1
      `
    )[0];
    if (existing) {
      created += 1;
      continue;
    }
    const wait = (lastSent.get(sender.userId) ?? 0) + CHAT_COOLDOWN_MS - Date.now();
    if (wait > 0) {
      await sleep(wait);
    }
    await sender.session.json(
      'post',
      `/api/v1/groups/${group.slug}/channels/${message.channel}/messages`,
      { body: { body: message.body }, expected: [200, 201] },
    );
    lastSent.set(sender.userId, Date.now());
    created += 1;
  }
  return created;
}

async function ensureBusinesses(
  app: INestApplication,
  db: DatabaseClient,
  users: Map<string, SeedUser>,
  seedop: SeedUser,
  location: { provinceId: string; districtId: string },
) {
  const names: string[] = [];
  const campaigns: string[] = [];
  const ads: string[] = [];
  const ledger = app.get(FinancialLedgerService);

  for (const def of DEMO_BUSINESSES) {
    const owner = users.get(def.owner);
    if (!owner) continue;
    const existing = (
      await db.sql<{ public_id: string; profile_public_id: string; profile_id: string }[]>`
        select o.public_id, op.public_id as profile_public_id, op.id as profile_id
        from organizations o
        join organization_memberships om
          on om.organization_id = o.id and om.role = 'owner' and om.status = 'active'
        join organization_profiles op on op.organization_id = o.id
        where om.user_id = ${owner.userId} and op.display_name = ${def.displayName}
        limit 1
      `
    )[0];

    let orgPublicId = existing?.public_id;
    let profilePublicId = existing?.profile_public_id;
    let profileId = existing?.profile_id;
    if (!existing) {
      const created = await owner.session.json<{
        organization: {
          publicId: string;
          profiles: Array<{ publicId: string }>;
        };
      }>('post', '/api/v1/organizations', {
        body: {
          type: 'business',
          legalName: def.legalName,
          registrationNumber: `DEMO-${def.key.toUpperCase()}`,
          taxNumber: `88${def.key
            .replace(/[^a-z0-9]/g, '')
            .padEnd(6, '0')
            .slice(0, 6)}`,
          displayName: def.displayName,
          description: def.description,
          provinceId: location.provinceId,
          districtId: location.districtId,
        },
        expected: 201,
      });
      orgPublicId = created.body.organization.publicId;
      profilePublicId = created.body.organization.profiles[0]?.publicId;
      const document = await owner.session.binary(
        'post',
        `/api/v1/organizations/${orgPublicId}/documents`,
        DEMO_PDF,
        'application/pdf',
        { expected: 201, query: { documentType: 'tax_certificate' } },
      );
      const documentPublicId = (document.body as { documents?: Array<{ publicId: string }> })
        .documents?.[0]?.publicId;
      await owner.session.json('post', `/api/v1/organizations/${orgPublicId}/submit`, {
        expected: [200, 201],
      });
      if (documentPublicId) {
        await seedop.session.json(
          'post',
          `/api/v1/admin/organization-documents/${documentPublicId}/accept`,
          { body: {}, expected: [200, 201] },
        );
      }
      await seedop.session.json('post', `/api/v1/admin/organizations/${orgPublicId}/approve`, {
        body: {},
        expected: [200, 201],
      });
      const row = (
        await db.sql<{ profile_id: string }[]>`
          select op.id as profile_id
          from organization_profiles op
          join organizations o on o.id = op.organization_id
          where o.public_id = ${orgPublicId}
          limit 1
        `
      )[0];
      profileId = row?.profile_id;
    }
    if (!orgPublicId || !profilePublicId || !profileId) continue;
    await owner.session.binary(
      'post',
      `/api/v1/organizations/${orgPublicId}/logo`,
      DEMO_LOGO,
      'image/png',
      { expected: [200, 201] },
    );
    names.push(def.displayName);

    const campaignExisting = (
      await db.sql<{ public_id: string }[]>`
        select public_id from promo_campaigns
        where organization_profile_id = ${profileId} and title = ${def.campaign.title}
        limit 1
      `
    )[0];
    if (!campaignExisting) {
      const startsAt = new Date(Date.now() - 60_000).toISOString();
      const endsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
      const createdCampaign = await owner.session.json<{ campaign: { publicId: string } }>(
        'post',
        '/api/v1/campaigns',
        {
          body: {
            organizationProfilePublicId: profilePublicId,
            title: def.campaign.title,
            description: def.campaign.description,
            benefitText: def.campaign.benefitText,
            termsText: def.campaign.termsText,
            category: def.campaign.category,
            provinceId: location.provinceId,
            districtId: location.districtId,
            startsAt,
            endsAt,
          },
          expected: 201,
        },
      );
      const submittedCampaign = await owner.session.json<{ campaign: { revision: number } }>(
        'post',
        `/api/v1/campaigns/${createdCampaign.body.campaign.publicId}/submit`,
        { expected: [200, 201] },
      );
      await seedop.session.json(
        'post',
        `/api/v1/admin/campaigns/${createdCampaign.body.campaign.publicId}/approve`,
        { body: { revision: submittedCampaign.body.campaign.revision }, expected: [200, 201] },
      );
    }
    campaigns.push(def.campaign.title);

    if (def.ad) {
      const adExisting = (
        await db.sql<{ public_id: string; status: string }[]>`
          select public_id, status from ad_campaigns
          where organization_profile_id = ${profileId} and title = ${def.ad.title}
          limit 1
        `
      )[0];
      if (adExisting) {
        await ensureDemoAdBannerVariants(app, db, adExisting.public_id);
      } else {
        const pricing = await owner.session.json<{
          pricing: Array<{ publicId: string; scope: string; priceKurus: string }>;
        }>('get', '/api/v1/ads/pricing', { expected: 200 });
        const rule = pricing.body.pricing.find((item) => item.scope === 'district');
        if (!rule) {
          throw new Error('District ad pricing rule is missing');
        }
        const createdAd = await owner.session.json<{ campaign: { publicId: string } }>(
          'post',
          '/api/v1/ads',
          {
            body: {
              organizationProfilePublicId: profilePublicId,
              title: def.ad.title,
              body: def.ad.body,
              pricingRulePublicId: rule.publicId,
              targetScope: 'district',
              provinceId: location.provinceId,
              districtId: location.districtId,
              startsAt: new Date(Date.now() + 60_000).toISOString(),
            },
            expected: 201,
          },
        );
        const adPublicId = createdAd.body.campaign.publicId;
        await owner.session.binary(
          'post',
          `/api/v1/ads/${adPublicId}/image`,
          DEMO_AD_IMAGE,
          'image/png',
          { expected: [200, 201] },
        );
        await owner.session.json('post', `/api/v1/ads/${adPublicId}/submit`, {
          expected: [200, 201],
        });
        await seedop.session.json('post', `/api/v1/admin/ads/${adPublicId}/approve`, {
          expected: [200, 201],
        });
        await topUpBusinessWallet(db, ledger, profileId, rule.priceKurus, `demo-ad-${def.key}`);
        await owner.session.json('post', `/api/v1/ads/${adPublicId}/activate`, {
          body: { idempotencyKey: `demo-ad-activate-${def.key}` },
          expected: [200, 201],
        });
        await db.sql`
          update ad_campaigns
          set starts_at = now() - interval '1 minute',
              ends_at = now() + interval '7 days',
              status = 'active',
              updated_at = now()
          where public_id = ${adPublicId}
        `;
      }
      ads.push(def.ad.title);
    }
  }

  return { names, campaigns, ads };
}

async function ensureDemoAdBannerVariants(
  app: INestApplication,
  db: DatabaseClient,
  adPublicId: string,
) {
  const row = (
    await db.sql<{ image_storage_key: string | null; image_mobile_storage_key: string | null }[]>`
      select image_storage_key, image_mobile_storage_key
      from ad_campaigns
      where public_id = ${adPublicId}
      limit 1
    `
  )[0];
  if (row?.image_mobile_storage_key && row.image_storage_key?.includes('-desktop.webp')) {
    return;
  }
  const storage = app.get(ObjectStorageService);
  const derivatives = await createAdBannerDerivatives(DEMO_AD_IMAGE);
  const desktopKey = storage.createAdImageKey(adPublicId, 'webp', 'desktop');
  const mobileKey = storage.createAdImageKey(adPublicId, 'webp', 'mobile');
  await storage.putObject({
    key: desktopKey,
    body: derivatives.desktop,
    mimeType: 'image/webp',
  });
  await storage.putObject({
    key: mobileKey,
    body: derivatives.mobile,
    mimeType: 'image/webp',
  });
  await db.sql`
    update ad_campaigns
    set image_storage_key = ${desktopKey},
        image_mobile_storage_key = ${mobileKey},
        updated_at = now()
    where public_id = ${adPublicId}
  `;
  for (const key of [row?.image_storage_key, row?.image_mobile_storage_key]) {
    if (key && key !== desktopKey && key !== mobileKey) {
      await storage.deleteObject(key).catch(() => undefined);
    }
  }
}

async function ensureDemoAuction(
  app: INestApplication,
  db: DatabaseClient,
  seedop: SeedUser,
  events: Map<string, { slug: string; publicId: string; title: string }>,
): Promise<string[]> {
  const event = events.get('sosyal-bulusma');
  if (!event) {
    throw new Error('Demo auction event was not created');
  }
  const existing = (
    await db.sql<{ public_id: string; status: string }[]>`
      select ea.public_id, ea.status
      from event_auctions ea
      join events e on e.id = ea.event_id
      where e.public_id = ${event.publicId}
      order by ea.created_at desc
      limit 1
    `
  )[0];
  let publicId = existing?.public_id;
  let status = existing?.status;
  const now = Date.now();
  const opensAt = new Date(now - 60_000).toISOString();
  const closesAt = new Date(now + 5 * 24 * 60 * 60 * 1000).toISOString();
  if (!publicId) {
    const created = await seedop.session.json<{ auction: { publicId: string; status: string } }>(
      'post',
      '/api/v1/admin/auctions',
      {
        body: {
          eventPublicId: event.publicId,
          scope: 'district',
          minimumCapacity: 40,
          opensAt,
          closesAt,
          paymentWindowHours: 24,
          requiredAmenitySlugs: [],
          organizationDescription:
            'Amasya merkezinde yerel işletmede kahve sohbeti ve tanışma buluşması. Amaç, katılımcıların sosyalleşeceği rahat bir oturma düzeni kurmak. İşletmeden klima, internet ve ikram hazırlığı beklenir. Etkinlik içeriği sohbet, kısa tanıtım ve serbest ağ kurmadır.',
          requiredFacilities: {
            hasInternet: true,
            hasAirConditioning: true,
          },
          codeHolderBenefits: [
            {
              title: 'Sıcak içecek',
              description:
                'Geçerli SosyoSpark etkinlik kodunu gösteren katılımcıya bir sıcak içecek.',
            },
            {
              title: 'Ayrılmış oturma',
              description: 'Kodlu katılımcılar için etkinliğe ayrılmış oturma bölümü.',
            },
          ],
        },
        expected: 201,
      },
    );
    publicId = created.body.auction.publicId;
    status = created.body.auction.status;
  }
  if (!publicId) {
    throw new Error('Demo auction could not be created');
  }
  const organizationBrief =
    'Amasya merkezinde yerel işletmede kahve sohbeti ve tanışma buluşması. Amaç, katılımcıların sosyalleşeceği rahat bir oturma düzeni kurmak. İşletmeden klima, internet ve ikram hazırlığı beklenir. Etkinlik içeriği sohbet, kısa tanıtım ve serbest ağ kurmadır.';
  await db.sql`
    update event_auctions
    set organization_description = coalesce(nullif(btrim(organization_description), ''), ${organizationBrief}),
        required_facilities = case
          when required_facilities is null or required_facilities = '{}'::jsonb
          then ${JSON.stringify({ hasInternet: true, hasAirConditioning: true })}::jsonb
          else required_facilities
        end,
        updated_at = now()
    where public_id = ${publicId}
  `;
  const benefitCount = (
    await db.sql<{ count: string }[]>`
      select count(*)::text as count
      from auction_code_holder_benefits b
      join event_auctions ea on ea.id = b.auction_id
      where ea.public_id = ${publicId}
    `
  )[0];
  if (Number(benefitCount?.count ?? 0) === 0) {
    await db.sql`
      insert into auction_code_holder_benefits (auction_id, position, title, description)
      select ea.id, 0, 'Sıcak içecek',
        'Geçerli SosyoSpark etkinlik kodunu gösteren katılımcıya bir sıcak içecek.'
      from event_auctions ea
      where ea.public_id = ${publicId}
    `;
    await db.sql`
      insert into auction_code_holder_benefits (auction_id, position, title, description)
      select ea.id, 1, 'Ayrılmış oturma',
        'Kodlu katılımcılar için etkinliğe ayrılmış oturma bölümü.'
      from event_auctions ea
      where ea.public_id = ${publicId}
    `;
  }
  if (status === 'draft') {
    const opened = await seedop.session.json<{ auction: { status: string } }>(
      'post',
      `/api/v1/admin/auctions/${publicId}/open`,
      { expected: [200, 201] },
    );
    status = opened.body.auction.status;
  }

  const org = (
    await db.sql<{ profile_public_id: string }[]>`
      select op.public_id as profile_public_id
      from users u
      join organization_memberships om
        on om.user_id = u.id and om.role = 'owner' and om.status = 'active'
      join organization_profiles op on op.organization_id = om.organization_id
      where u.normalized_email = ${DEMO_BUSINESS_EMAIL}
      order by op.created_at asc
      limit 1
    `
  )[0];
  if (!org) {
    throw new Error('Demo business profile is missing for auction bid');
  }
  const bidExists = (
    await db.sql<{ public_id: string }[]>`
      select b.public_id
      from auction_bids b
      join event_auctions ea on ea.id = b.auction_id
      join organization_profiles op on op.id = b.organization_profile_id
      where ea.public_id = ${publicId}
        and op.public_id = ${org.profile_public_id}
        and b.status in ('submitted', 'selected')
      limit 1
    `
  )[0];
  if (!bidExists) {
    const business = new DemoSession(request.agent(app.getHttpServer()));
    await business.json('post', '/api/v1/auth/login', {
      body: { email: DEMO_BUSINESS_EMAIL, password: DEMO_BUSINESS_PASSWORD },
      expected: [200, 201],
    });
    await business.json('post', `/api/v1/auctions/${publicId}/bids`, {
      body: {
        organizationProfilePublicId: org.profile_public_id,
        amountKurus: DEMO_AUCTION_BID_KURUS,
        participantBenefit: 'Etkinlik katılımcılarına ücretsiz sıcak içecek.',
        facilityCommitments: ['Ayrılmış oturma alanı ve Wi-Fi'],
        idempotencyKey: 'demo-auction-bid-yesilirmak',
      },
      expected: 201,
    });
  }
  return [`${DEMO_AUCTION_TITLE} (${status ?? 'open'})`];
}

async function topUpBusinessWallet(
  db: DatabaseClient,
  ledger: FinancialLedgerService,
  profileId: string,
  amountKurus: string,
  key: string,
) {
  const platformCash = await db.sql.begin((sql) =>
    ledger.ensurePlatformAccount(sql, 'platform_cash_eft'),
  );
  const wallet = await db.sql.begin((sql) => ledger.ensureBusinessWalletAccount(sql, profileId));
  await ledger.post({
    transactionType: 'demo_seed_business_topup',
    correlationId: `demo-seed-topup:${key}`,
    idempotencyActorId: profileId,
    idempotencyOperation: 'demo.seed.business_topup',
    idempotencyKey: key,
    descriptionCode: 'demo_seed_business_topup',
    createdByUserId: null,
    entries: [
      { accountId: platformCash, direction: 'debit', amountKurus },
      { accountId: wallet, direction: 'credit', amountKurus },
    ],
  });
}

async function ensureStories(db: DatabaseClient, users: Map<string, SeedUser>) {
  let count = 0;
  for (const story of DEMO_STORIES) {
    const author = users.get(story.author);
    if (!author) continue;
    const existing = (
      await db.sql<{ id: string }[]>`
        select id from stories
        where user_id = ${author.userId}
          and text = ${story.text}
          and deleted_at is null
          and expires_at > now()
        limit 1
      `
    )[0];
    if (existing) {
      count += 1;
      continue;
    }
    const uploaded = await author.session.binary(
      'post',
      '/api/v1/stories/media',
      DEMO_STORY_IMAGE,
      'image/png',
      { expected: 201 },
    );
    const mediaToken = (uploaded.body as { mediaToken?: string }).mediaToken;
    if (!mediaToken) continue;
    await author.session.json('post', '/api/v1/stories', {
      body: { mediaToken, visibility: 'public', text: story.text },
      expected: 201,
    });
    count += 1;
  }
  return count;
}

async function ensureSaves(
  users: Map<string, SeedUser>,
  groups: Map<string, { slug: string; publicId: string; name: string }>,
  events: Map<string, { slug: string; publicId: string; title: string }>,
  posts: Map<string, { publicId: string; author: string }>,
) {
  for (const save of DEMO_SAVES) {
    const user = users.get(save.user);
    if (!user) continue;
    const publicId =
      save.entity === 'post'
        ? posts.get(save.ref)?.publicId
        : save.entity === 'event'
          ? events.get(save.ref)?.publicId
          : groups.get(save.ref)?.publicId;
    if (!publicId) continue;
    await user.session.json('post', '/api/v1/saved', {
      body: { entityType: save.entity, publicId },
      expected: [200, 201],
    });
  }
}

async function ensureShowcase(
  db: DatabaseClient,
  users: Map<string, SeedUser>,
  locations: LocationIds,
) {
  const itemMap = new Map<string, { publicId: string; id: string; ownerUserId: string }>();

  for (const def of DEMO_SHOWCASE_ITEMS) {
    const seller = users.get(def.seller);
    if (!seller) continue;

    // Grant premium active subscription to seller if not present
    const [existingSub] = await db.sql<{ id: string }[]>`
      select id from user_premium_subscriptions
      where user_id = ${seller.userId} and status = 'active'
      limit 1
    `;
    if (!existingSub) {
      const [plan] = await db.sql<{ id: string }[]>`
        select id from premium_plans where code = 'monthly' and active = true limit 1
      `;
      if (plan) {
        const [tx] = await db.sql<{ id: string }[]>`
          insert into ledger_transactions (
            transaction_type, correlation_id, idempotency_actor_id, idempotency_operation,
            idempotency_key, description_code, created_by_user_id, status, request_hash
          )
          values (
            'premium_purchase', ${seller.userId}, ${seller.userId}, 'demo.grant',
            ${randomUUID()}, 'demo_grant', ${seller.userId}, 'posted', ${randomUUID()}
          )
          returning id
        `;
        await db.sql`
          insert into user_premium_subscriptions (
            user_id, plan_id, status, starts_at, expires_at, purchase_ledger_transaction_id
          )
          values (
            ${seller.userId}, ${plan.id}, 'active', now() - interval '1 hour', now() + interval '90 days', ${tx!.id}
          )
        `;
      }
    }

    const existing = (
      await db.sql<{ id: string; public_id: string; owner_user_id: string }[]>`
        select id, public_id, owner_user_id from showcase_items
        where owner_user_id = ${seller.userId} and title = ${def.title}
        limit 1
      `
    )[0];

    if (existing) {
      itemMap.set(def.key, {
        publicId: existing.public_id,
        id: existing.id,
        ownerUserId: existing.owner_user_id,
      });
      continue;
    }

    const loc = locations[def.location];
    const created = await seller.session.json<{ item: { publicId: string; id: string } }>(
      'post',
      '/api/v1/showcase/items',
      {
        body: {
          title: def.title,
          description: def.description,
          itemType: def.itemType,
          priceKurus: def.priceKurus,
          deliveryMethod: def.deliveryMethod,
          provinceId: loc.provinceId,
          districtId: loc.districtId,
        },
        expected: [200, 201],
      },
    );

    const publicId = created.body.item.publicId;

    // Upload sample image
    await seller.session.binary(
      'post',
      `/api/v1/showcase/items/${publicId}/images`,
      DEMO_POST_IMAGE,
      'image/png',
      { expected: [200, 201] },
    );

    if (def.status === 'active') {
      await seller.session.json('post', `/api/v1/showcase/items/${publicId}/publish`, {
        expected: [200, 201],
      });
    } else if (def.status === 'reserved') {
      await seller.session.json('post', `/api/v1/showcase/items/${publicId}/publish`, {
        expected: [200, 201],
      });
      await seller.session.json('post', `/api/v1/showcase/items/${publicId}/reserve`, {
        expected: [200, 201],
      });
    } else if (def.status === 'sold') {
      await seller.session.json('post', `/api/v1/showcase/items/${publicId}/publish`, {
        expected: [200, 201],
      });
      await seller.session.json('post', `/api/v1/showcase/items/${publicId}/sold`, {
        expected: [200, 201],
      });
    } else if (def.status === 'archived') {
      await seller.session.json('post', `/api/v1/showcase/items/${publicId}/archive`, {
        expected: [200, 201],
      });
    }

    const [itemRow] = await db.sql<{ id: string }[]>`
      select id from showcase_items where public_id = ${publicId} limit 1
    `;
    itemMap.set(def.key, { publicId, id: itemRow?.id ?? '', ownerUserId: seller.userId });
  }

  // Seed conversations
  for (const convDef of DEMO_SHOWCASE_CONVERSATIONS) {
    const item = itemMap.get(convDef.itemKey);
    const buyer = users.get(convDef.buyer);
    if (!item || !buyer) continue;

    const existingConv = (
      await db.sql<{ id: string; public_id: string }[]>`
        select id, public_id from showcase_conversations
        where item_id = ${item.id} and buyer_user_id = ${buyer.userId}
        limit 1
      `
    )[0];

    if (existingConv) continue;

    if (convDef.messages.length > 0 && convDef.messages[0]) {
      const firstMsg = convDef.messages[0];
      const convRes = await buyer.session.json<{ conversation: { publicId: string } }>(
        'post',
        '/api/v1/showcase/conversations',
        {
          body: { itemPublicId: item.publicId, initialMessage: firstMsg.body },
          expected: [200, 201],
        },
      );
      const convPublicId = convRes.body.conversation.publicId;

      for (let i = 1; i < convDef.messages.length; i++) {
        const msg = convDef.messages[i];
        if (!msg) continue;
        const sender = users.get(msg.sender);
        if (!sender) continue;
        await db.sql`delete from chat_send_cooldowns where user_id = ${sender.userId}`;
        await sender.session.json(
          'post',
          `/api/v1/showcase/conversations/${convPublicId}/messages`,
          {
            body: { body: msg.body },
            expected: [200, 201],
          },
        );
      }
    }
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
