import type { DatabaseClient } from '@sosyospark/database';
import request from 'supertest';
import type { INestApplication } from '@nestjs/common';
import { DEMO_OPERATOR_ACCOUNTS, type DemoOperatorAccountDef } from './demo-catalog.js';
import { DemoHttpError, DemoSession } from './demo-http.js';
import { verifyDemoEmail } from './demo-verification.js';
import {
  DEMO_BUSINESS_COVER,
  DEMO_GALLERY,
  DEMO_INSTITUTION_COVER,
  DEMO_INSTITUTION_LOGO,
  DEMO_LOGO,
  DEMO_PDF,
} from './demo-media.js';

export interface DemoOperatorSeedResult {
  kind: 'business' | 'institution';
  email: string;
  password: string;
  displayName: string;
  slug: string;
  orgPublicId: string;
  status: string;
  created: boolean;
  posts: number;
  announcements: number;
  campaigns: string[];
  events: string[];
}

type Location = { provinceId: string; districtId: string };

export async function ensureOperatorAccounts(params: {
  app: INestApplication;
  db: DatabaseClient;
  seedop: DemoSession;
  location: Location;
}): Promise<DemoOperatorSeedResult[]> {
  const results: DemoOperatorSeedResult[] = [];
  for (const def of DEMO_OPERATOR_ACCOUNTS) {
    results.push(
      await ensureOperatorAccount(params.app, params.db, params.seedop, def, params.location),
    );
  }
  return results;
}

async function ensureOperatorAccount(
  app: INestApplication,
  db: DatabaseClient,
  seedop: DemoSession,
  def: DemoOperatorAccountDef,
  location: Location,
): Promise<DemoOperatorSeedResult> {
  const session = new DemoSession(request.agent(app.getHttpServer()));
  const existing = (
    await db.sql<{ id: string }[]>`
      select id from users where normalized_email = ${def.email.toLowerCase()} limit 1
    `
  )[0];

  let created = false;
  if (existing) {
    await verifyDemoEmail(db, def.email);
    await session.json('post', '/api/v1/auth/login', {
      body: { email: def.email, password: def.password },
      expected: [200, 201],
    });
  } else {
    const path =
      def.accountKind === 'business'
        ? '/api/v1/auth/register/business'
        : '/api/v1/auth/register/institution';
    const body: Record<string, unknown> = {
      email: def.email,
      password: def.password,
      phone: def.phone,
      legalName: def.legalName,
      addressText: def.addressText,
      provinceId: location.provinceId,
      districtId: location.districtId,
      termsAccepted: true,
      privacyAccepted: true,
    };
    await session.json('post', path, { body, expected: 201 });
    await verifyDemoEmail(db, def.email);
    await session.json('post', '/api/v1/auth/login', {
      body: { email: def.email, password: def.password },
      expected: 200,
    });
    created = true;
  }

  const org = await loadManagedOrg(db, def.email);
  if (!org) {
    throw new Error(`Demo ${def.accountKind} organization was not created for ${def.email}`);
  }

  if (org.status === 'draft' || org.status === 'rejected' || org.status === 'changes_requested') {
    await session.json(
      'patch',
      `/api/v1/organizations/${org.publicId}/profiles/${org.profilePublicId}`,
      {
        body: {
          displayName: def.displayName,
          description: def.description,
          addressText: def.addressText,
          publicPhone: def.phone,
          publicEmail: def.email,
        },
        expected: [200, 201],
      },
    );
    const document = await session.binary(
      'post',
      `/api/v1/organizations/${org.publicId}/documents`,
      DEMO_PDF,
      'application/pdf',
      { expected: 201, query: { documentType: def.documentType } },
    );
    const docs =
      (document.body as { documents?: Array<{ publicId: string; status: string }> }).documents ??
      [];
    const documentPublicId =
      docs.find((item) => item.status === 'pending')?.publicId ?? docs.at(-1)?.publicId;
    await session.binary(
      'post',
      `/api/v1/organizations/${org.publicId}/logo`,
      def.accountKind === 'institution' ? DEMO_INSTITUTION_LOGO : DEMO_LOGO,
      'image/png',
      { expected: 200 },
    );
    await session.json('post', `/api/v1/organizations/${org.publicId}/submit`, {
      expected: [200, 201],
    });
    if (documentPublicId) {
      await seedop.json('post', `/api/v1/admin/organization-documents/${documentPublicId}/accept`, {
        body: {},
        expected: [200, 201],
      });
    }
    await seedop.json('post', `/api/v1/admin/organizations/${org.publicId}/approve`, {
      body: {},
      expected: [200, 201],
    });
  } else if (org.status === 'pending_approval') {
    const docs = await session.json<{ documents: Array<{ publicId: string; status: string }> }>(
      'get',
      `/api/v1/organizations/${org.publicId}/documents`,
      { expected: 200 },
    );
    const pending = docs.body.documents.find((doc) => doc.status === 'pending');
    if (pending) {
      await seedop.json('post', `/api/v1/admin/organization-documents/${pending.publicId}/accept`, {
        body: {},
        expected: [200, 201],
      });
    }
    await seedop.json('post', `/api/v1/admin/organizations/${org.publicId}/approve`, {
      body: {},
      expected: [200, 201],
    });
  }

  const approved = await loadManagedOrg(db, def.email);
  if (!approved || approved.status !== 'active') {
    throw new Error(`Demo ${def.accountKind} organization is not active for ${def.email}`);
  }

  await session.binary(
    'post',
    `/api/v1/organizations/${approved.publicId}/logo`,
    def.accountKind === 'institution' ? DEMO_INSTITUTION_LOGO : DEMO_LOGO,
    'image/png',
    { expected: [200, 201] },
  );
  await session.binary(
    'post',
    `/api/v1/organizations/${approved.publicId}/cover`,
    def.accountKind === 'institution' ? DEMO_INSTITUTION_COVER : DEMO_BUSINESS_COVER,
    'image/png',
    { expected: [200, 201] },
  );
  await session.json('patch', `/api/v1/organizations/${approved.publicId}/opening-hours`, {
    body: { openingHours: { days: def.openingHours } },
    expected: [200, 201],
  });
  await session.json('put', `/api/v1/organizations/${approved.publicId}/amenities`, {
    body: { slugs: def.amenities },
    expected: [200, 201],
  });
  if (def.accountKind === 'business' && def.facilities) {
    await session.json('put', `/api/v1/organizations/${approved.publicId}/facilities`, {
      body: def.facilities,
      expected: [200, 201],
    });
  }

  await ensureGallery(session, db, approved);
  if (def.menu) {
    await ensureMenu(session, db, approved, def);
  }
  const posts = await ensureOperatorPosts(session, db, approved, def);
  const announcements = await ensureAnnouncements(session, db, approved, def);
  const campaigns = def.campaign
    ? await ensureOperatorCampaign(session, db, seedop, approved, def, location)
    : [];
  const events = def.event ? await ensureOperatorEvent(session, db, seedop, approved, def) : [];

  return {
    kind: def.accountKind,
    email: def.email,
    password: def.password,
    displayName: def.displayName,
    slug: approved.slug,
    orgPublicId: approved.publicId,
    status: approved.status,
    created,
    posts,
    announcements,
    campaigns,
    events,
  };
}

async function loadManagedOrg(db: DatabaseClient, email: string) {
  const rows = await db.sql<
    {
      public_id: string;
      profile_public_id: string;
      profile_id: string;
      slug: string;
      status: string;
    }[]
  >`
    select o.public_id, op.public_id as profile_public_id, op.id as profile_id, op.slug, o.status
    from users u
    join organization_memberships om
      on om.user_id = u.id and om.role = 'owner' and om.status = 'active'
    join organizations o on o.id = om.organization_id
    join organization_profiles op on op.organization_id = o.id
    where u.normalized_email = ${email.toLowerCase()}
    order by op.created_at asc
    limit 1
  `;
  const row = rows[0];
  if (!row) return null;
  return {
    publicId: row.public_id,
    profilePublicId: row.profile_public_id,
    profileId: row.profile_id,
    slug: row.slug,
    status: row.status,
  };
}

async function ensureGallery(
  session: DemoSession,
  db: DatabaseClient,
  org: { publicId: string; profileId: string },
) {
  const existing =
    (
      await db.sql<{ count: number }[]>`
      select count(*)::int as count
      from organization_gallery_images
      where organization_profile_id = ${org.profileId}
    `
    )[0]?.count ?? 0;
  for (const image of DEMO_GALLERY.slice(existing)) {
    await session.binary(
      'post',
      `/api/v1/organizations/${org.publicId}/gallery`,
      image,
      'image/png',
      { expected: [200, 201] },
    );
  }
}

async function ensureMenu(
  session: DemoSession,
  db: DatabaseClient,
  org: { publicId: string; profileId: string },
  def: DemoOperatorAccountDef,
) {
  const menu = def.menu;
  if (!menu) return;
  const existing = (
    await db.sql<{ public_id: string }[]>`
      select public_id from organization_menu_categories
      where organization_profile_id = ${org.profileId} and name = ${menu.category}
      limit 1
    `
  )[0];
  let categoryPublicId = existing?.public_id;
  if (!categoryPublicId) {
    const created = await session.json<{ categories: Array<{ publicId: string; name: string }> }>(
      'post',
      `/api/v1/organizations/${org.publicId}/menu/categories`,
      { body: { name: menu.category }, expected: 201 },
    );
    categoryPublicId = created.body.categories.find(
      (item) => item.name === menu.category,
    )?.publicId;
  }
  if (!categoryPublicId) return;
  const items = await db.sql<{ name: string }[]>`
    select i.name
    from organization_menu_items i
    join organization_menu_categories c on c.id = i.category_id
    where c.public_id = ${categoryPublicId}
  `;
  const have = new Set(items.map((item) => item.name));
  for (const item of menu.items) {
    if (have.has(item.name)) continue;
    await session.json(
      'post',
      `/api/v1/organizations/${org.publicId}/menu/categories/${categoryPublicId}/items`,
      {
        body: {
          name: item.name,
          description: item.description,
          priceKurus: item.priceKurus,
        },
        expected: 201,
      },
    );
  }
}

async function ensureOperatorPosts(
  session: DemoSession,
  db: DatabaseClient,
  org: { publicId: string; profileId: string },
  def: DemoOperatorAccountDef,
) {
  let created = 0;
  for (const body of def.posts) {
    const existing = (
      await db.sql<{ public_id: string }[]>`
        select p.public_id
        from posts p
        join organizations o on o.id = p.organization_id
        where o.public_id = ${org.publicId} and p.body = ${body} and p.status = 'published'
        limit 1
      `
    )[0];
    if (existing) {
      created += 1;
      continue;
    }
    await session.json('post', `/api/v1/organizations/${org.publicId}/posts`, {
      body: { scope: 'district', body },
      expected: 201,
    });
    created += 1;
  }
  return created;
}

async function ensureAnnouncements(
  session: DemoSession,
  db: DatabaseClient,
  org: { publicId: string },
  def: DemoOperatorAccountDef,
) {
  let created = 0;
  for (const announcement of def.announcements) {
    const existing = (
      await db.sql<{ public_id: string; status: string }[]>`
        select a.public_id, a.status
        from organization_announcements a
        join organizations o on o.id = a.organization_id
        where o.public_id = ${org.publicId} and a.title = ${announcement.title}
        order by case when a.status = 'published' then 0 else 1 end, a.created_at desc
        limit 1
      `
    )[0];
    if (existing?.status === 'published') {
      created += 1;
      continue;
    }
    let publicId = existing?.status === 'draft' ? existing.public_id : undefined;
    if (!publicId) {
      const createdAnnouncement = await session.json<{ announcement: { publicId: string } }>(
        'post',
        `/api/v1/organizations/${org.publicId}/announcements`,
        { body: announcement, expected: 201 },
      );
      publicId = createdAnnouncement.body.announcement.publicId;
    }
    if (!publicId) continue;
    await session.json(
      'post',
      `/api/v1/organizations/${org.publicId}/announcements/${publicId}/publish`,
      { expected: [200, 201] },
    );
    created += 1;
  }
  return created;
}

async function ensureOperatorCampaign(
  session: DemoSession,
  db: DatabaseClient,
  seedop: DemoSession,
  org: { publicId: string; profilePublicId: string; profileId: string },
  def: DemoOperatorAccountDef,
  location: Location,
) {
  const campaign = def.campaign;
  if (!campaign) return [];
  const existing = (
    await db.sql<{ public_id: string }[]>`
      select public_id from promo_campaigns
      where organization_profile_id = ${org.profileId} and title = ${campaign.title}
      limit 1
    `
  )[0];
  if (!existing) {
    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const endsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    const createdCampaign = await session.json<{ campaign: { publicId: string } }>(
      'post',
      '/api/v1/campaigns',
      {
        body: {
          organizationProfilePublicId: org.profilePublicId,
          title: campaign.title,
          description: campaign.description,
          benefitText: campaign.benefitText,
          termsText: campaign.termsText,
          category: campaign.category,
          provinceId: location.provinceId,
          districtId: location.districtId,
          startsAt,
          endsAt,
        },
        expected: 201,
      },
    );
    const submittedCampaign = await session.json<{ campaign: { revision: number } }>(
      'post',
      `/api/v1/campaigns/${createdCampaign.body.campaign.publicId}/submit`,
      {
        expected: [200, 201],
      },
    );
    await seedop.json(
      'post',
      `/api/v1/admin/campaigns/${createdCampaign.body.campaign.publicId}/approve`,
      { body: { revision: submittedCampaign.body.campaign.revision }, expected: [200, 201] },
    );
  }
  return [campaign.title];
}

async function ensureOperatorEvent(
  session: DemoSession,
  db: DatabaseClient,
  seedop: DemoSession,
  org: { publicId: string },
  def: DemoOperatorAccountDef,
) {
  const event = def.event;
  if (!event) return [];
  const existing = (
    await db.sql<{ slug: string; public_id: string }[]>`
      select e.slug, e.public_id
      from events e
      join users u on u.id = e.organizer_user_id
      join organization_memberships om
        on om.user_id = u.id and om.role = 'owner' and om.status = 'active'
      join organizations o on o.id = om.organization_id
      where o.public_id = ${org.publicId} and e.title = ${event.title}
      limit 1
    `
  )[0];
  if (existing) return [event.title];

  const start = new Date();
  start.setUTCDate(start.getUTCDate() + Math.max(event.offsetDays, 3));
  start.setUTCHours(18, 0, 0, 0);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const deadline = new Date(start.getTime() - 60 * 60 * 1000);
  try {
    const created = await session.json<{ event: { slug: string; publicId: string } }>(
      'post',
      '/api/v1/events',
      {
        body: {
          title: event.title,
          description: event.description,
          categorySlug: event.categorySlug,
          organizerType: 'user',
          scope: 'district',
          capacity: 80,
          startsAt: start.toISOString(),
          endsAt: end.toISOString(),
          registrationDeadline: deadline.toISOString(),
          venueName: event.venueName,
          addressText: event.addressText,
          publicParticipantList: true,
        },
        expected: 201,
      },
    );
    await session.json('post', `/api/v1/events/${created.body.event.slug}/submit`, {
      expected: [200, 201],
    });
    await seedop.json('post', `/api/v1/admin/events/${created.body.event.publicId}/approve`, {
      body: {},
      expected: [200, 201],
    });
    return [event.title];
  } catch (error) {
    if (error instanceof DemoHttpError && (error.status === 403 || error.status === 404)) {
      return [];
    }
    throw error;
  }
}
