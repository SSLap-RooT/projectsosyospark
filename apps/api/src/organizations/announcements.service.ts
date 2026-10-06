import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  CreateOrganizationAnnouncement,
  OrganizationAnnouncement,
  OrganizationAnnouncementsQuery,
  UpdateOrganizationAnnouncement,
} from '@sosyospark/contracts';
import { notifyAnnouncementFollowers, type DatabaseClient } from '@sosyospark/database';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { RateLimitService } from '../auth/rate-limit.service.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { canManageOrganization } from './organization-policy.js';
import { OrganizationsRepository } from './organizations.repository.js';
import { DATABASE_CLIENT } from '../tokens.js';

type AnnouncementRow = {
  public_id: string;
  organization_public_id: string;
  organization_slug: string;
  organization_name: string;
  organization_type: OrganizationAnnouncement['organizationType'];
  title: string;
  body: string;
  status: OrganizationAnnouncement['status'];
  published_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

const ANNOUNCEMENT_SELECT = `
  select a.public_id, o.public_id as organization_public_id, op.slug as organization_slug,
    op.display_name as organization_name, o.type as organization_type,
    a.title, a.body, a.status, a.published_at, a.created_at, a.updated_at
  from organization_announcements a
  join organizations o on o.id = a.organization_id
  join organization_profiles op on op.organization_id = o.id
    and op.id = (
      select p.id from organization_profiles p
      where p.organization_id = o.id
      order by p.created_at asc
      limit 1
    )
`;

@Injectable()
export class AnnouncementsService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(OrganizationsRepository) private readonly organizations: OrganizationsRepository,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
    @Inject(NotificationsService) private readonly notifications: NotificationsService,
    @Inject(ModerationService) private readonly moderation: ModerationService,
  ) {}

  async listPublic(scope: ViewerScope, slug: string, query: OrganizationAnnouncementsQuery) {
    const profile = await this.organizations.findPublicBySlug(scope, slug);
    if (!profile) throw announcementNotFound();
    const rows = await this.database.sql<AnnouncementRow[]>`
      ${this.database.sql.unsafe(ANNOUNCEMENT_SELECT)}
      where a.organization_id = ${profile.organizationId}
        and a.status = 'published'
        and (${query.cursor ?? null}::uuid is null or a.public_id < ${query.cursor ?? null}::uuid)
      order by a.published_at desc, a.public_id desc
      limit ${query.limit + 1}
    `;
    const page = rows.slice(0, query.limit);
    return {
      announcements: page.map(toAnnouncement),
      nextCursor: rows.length > query.limit ? (page.at(-1)?.public_id ?? null) : null,
    };
  }

  async listManage(
    userId: string,
    organizationPublicId: string,
    query: OrganizationAnnouncementsQuery,
  ) {
    await this.requireManager(userId, organizationPublicId);
    const rows = await this.database.sql<AnnouncementRow[]>`
      ${this.database.sql.unsafe(ANNOUNCEMENT_SELECT)}
      where o.public_id = ${organizationPublicId}
        and (${query.cursor ?? null}::uuid is null or a.public_id < ${query.cursor ?? null}::uuid)
      order by a.updated_at desc, a.public_id desc
      limit ${query.limit + 1}
    `;
    const page = rows.slice(0, query.limit);
    return {
      announcements: page.map(toAnnouncement),
      nextCursor: rows.length > query.limit ? (page.at(-1)?.public_id ?? null) : null,
    };
  }

  async create(
    userId: string,
    organizationPublicId: string,
    input: CreateOrganizationAnnouncement,
  ): Promise<OrganizationAnnouncement> {
    await this.rateLimit.assertUserAction(userId, 'announcement.create', 20, 3600);
    const org = await this.requireManager(userId, organizationPublicId);
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    const inserted = (
      await this.database.sql<{ public_id: string }[]>`
        insert into organization_announcements (
          organization_id, created_by_user_id, title, body, status
        )
        values (${org.organizationId}, ${userId}, ${input.title}, ${input.body}, 'draft')
        returning public_id
      `
    )[0];
    if (!inserted) throw announcementNotFound();
    return this.requireByPublicId(inserted.public_id);
  }

  async update(
    userId: string,
    organizationPublicId: string,
    announcementPublicId: string,
    input: UpdateOrganizationAnnouncement,
  ): Promise<OrganizationAnnouncement> {
    await this.requireManager(userId, organizationPublicId);
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    const current = await this.requireOwned(organizationPublicId, announcementPublicId);
    if (current.status === 'archived') throw announcementNotFound();
    await this.database.sql`
      update organization_announcements
      set
        title = coalesce(${input.title ?? null}, title),
        body = coalesce(${input.body ?? null}, body),
        updated_at = now()
      where public_id = ${announcementPublicId}
    `;
    return this.requireByPublicId(announcementPublicId);
  }

  async publish(
    userId: string,
    organizationPublicId: string,
    announcementPublicId: string,
  ): Promise<OrganizationAnnouncement> {
    await this.requireManager(userId, organizationPublicId);
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    const current = await this.requireOwned(organizationPublicId, announcementPublicId);
    if (current.status === 'archived') throw announcementNotFound();
    const delivered = await this.database.sql.begin(async (sql) => {
      const updated = await sql`
        update organization_announcements
        set status = 'published', published_at = coalesce(published_at, now()), archived_at = null, updated_at = now()
        where public_id = ${announcementPublicId} and status in ('draft', 'published') returning id
      `;
      if (!updated.length) throw announcementNotFound();
      return notifyAnnouncementFollowers(sql, announcementPublicId);
    });
    this.notifications.announceCommitted(delivered);
    return this.requireByPublicId(announcementPublicId);
  }

  async archive(
    userId: string,
    organizationPublicId: string,
    announcementPublicId: string,
  ): Promise<OrganizationAnnouncement> {
    await this.requireManager(userId, organizationPublicId);
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    await this.requireOwned(organizationPublicId, announcementPublicId);
    await this.database.sql`
      update organization_announcements
      set status = 'archived', archived_at = now(), updated_at = now()
      where public_id = ${announcementPublicId}
    `;
    return this.requireByPublicId(announcementPublicId);
  }

  private async requireManager(userId: string, organizationPublicId: string) {
    const profiles = await this.organizations.profilesForManage(organizationPublicId, userId);
    const role = profiles[0]?.viewerRole ?? null;
    if (
      !canManageOrganization(role) ||
      profiles[0]?.organizationStatus !== 'active' ||
      profiles[0]?.status !== 'active'
    ) {
      throw announcementNotFound();
    }
    return {
      organizationId: profiles[0]!.organizationId,
    };
  }

  private async requireOwned(organizationPublicId: string, announcementPublicId: string) {
    const row = (
      await this.database.sql<AnnouncementRow[]>`
        ${this.database.sql.unsafe(ANNOUNCEMENT_SELECT)}
        where a.public_id = ${announcementPublicId} and o.public_id = ${organizationPublicId}
        limit 1
      `
    )[0];
    if (!row) throw announcementNotFound();
    return row;
  }

  private async requireByPublicId(publicId: string): Promise<OrganizationAnnouncement> {
    const row = (
      await this.database.sql<AnnouncementRow[]>`
        ${this.database.sql.unsafe(ANNOUNCEMENT_SELECT)}
        where a.public_id = ${publicId}
        limit 1
      `
    )[0];
    if (!row) throw announcementNotFound();
    return toAnnouncement(row);
  }
}

function toAnnouncement(row: AnnouncementRow): OrganizationAnnouncement {
  return {
    publicId: row.public_id,
    organizationPublicId: row.organization_public_id,
    organizationSlug: row.organization_slug,
    organizationName: row.organization_name,
    organizationType: row.organization_type,
    title: row.title,
    body: row.body,
    status: row.status,
    publishedAt: row.published_at ? iso(row.published_at) : null,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function announcementNotFound(): HttpException {
  return new HttpException(
    { code: 'ANNOUNCEMENT_NOT_FOUND', message: 'Announcement not found' },
    HttpStatus.NOT_FOUND,
  );
}
