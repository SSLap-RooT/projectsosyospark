import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  SaveItemRequest,
  SavedEntityType,
  SavedItem,
  SavedItemsQuery,
  SavedStatusTarget,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { RateLimitService } from '../auth/rate-limit.service.js';
import { CampaignsService } from '../campaigns/campaigns.service.js';
import { EventsService } from '../events/events.service.js';
import { GroupsService } from '../groups/groups.service.js';
import { LocationsService } from '../locations/locations.service.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { OrganizationsService } from '../organizations/organizations.service.js';
import { PostsService } from '../posts/posts.service.js';
import { DATABASE_CLIENT } from '../tokens.js';

const CURSOR_VERSION = 1;

type SavedRow = {
  entityType: SavedEntityType;
  entityPublicId: string;
  createdAt: Date | string;
  id: string;
};

@Injectable()
export class SavedService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(LocationsService) private readonly locations: LocationsService,
    @Inject(PostsService) private readonly posts: PostsService,
    @Inject(EventsService) private readonly events: EventsService,
    @Inject(GroupsService) private readonly groups: GroupsService,
    @Inject(OrganizationsService) private readonly organizations: OrganizationsService,
    @Inject(CampaignsService) private readonly campaigns: CampaignsService,
    @Inject(RateLimitService) private readonly rateLimit: RateLimitService,
  ) {}

  async save(userId: string, input: SaveItemRequest): Promise<{ ok: true; saved: true }> {
    await this.rateLimit.assertUserAction(userId, 'saved.save', 60, 60);
    const scope = await this.locations.buildViewerScope(userId);
    const visible = await this.resolveVisible(scope, input.entityType, input.publicId);
    if (!visible) {
      throw savedNotFound();
    }
    await this.database.sql`
      insert into saved_items (user_id, entity_type, entity_public_id)
      values (${userId}, ${input.entityType}, ${input.publicId})
      on conflict (user_id, entity_type, entity_public_id) do nothing
    `;
    return { ok: true, saved: true };
  }

  async unsave(
    userId: string,
    entityType: SavedEntityType,
    publicId: string,
  ): Promise<{ ok: true; saved: false }> {
    await this.rateLimit.assertUserAction(userId, 'saved.unsave', 60, 60);
    await this.database.sql`
      delete from saved_items
      where user_id = ${userId}
        and entity_type = ${entityType}
        and entity_public_id = ${publicId}
    `;
    return { ok: true, saved: false };
  }

  async status(userId: string, entityType: SavedEntityType, publicId: string) {
    const rows = await this.database.sql<{ exists: boolean }[]>`
      select exists (
        select 1 from saved_items
        where user_id = ${userId}
          and entity_type = ${entityType}
          and entity_public_id = ${publicId}
      ) as exists
    `;
    return { saved: Boolean(rows[0]?.exists) };
  }

  async batchStatus(userId: string, requested: SavedStatusTarget[]) {
    const items = Array.from(
      new Map(requested.map((item) => [`${item.entityType}:${item.publicId}`, item])).values(),
    );
    const payload = items.map((item) => ({
      entity_type: item.entityType,
      public_id: item.publicId,
    }));
    const rows = await this.database.sql<{ entityType: SavedEntityType; publicId: string }[]>`
      with requested as (
        select entity_type::saved_entity_type as entity_type, public_id::uuid as public_id
        from jsonb_to_recordset(${JSON.stringify(payload)}::jsonb)
          as item(entity_type text, public_id text)
      )
      select saved.entity_type as "entityType", saved.entity_public_id as "publicId"
      from saved_items saved
      join requested
        on requested.entity_type = saved.entity_type
       and requested.public_id = saved.entity_public_id
      where saved.user_id = ${userId}
    `;
    const saved = new Set(rows.map((row) => `${row.entityType}:${row.publicId}`));
    return {
      statuses: items.map((item) => ({
        ...item,
        saved: saved.has(`${item.entityType}:${item.publicId}`),
      })),
    };
  }

  async list(userId: string, query: SavedItemsQuery) {
    const scope = await this.locations.buildViewerScope(userId);
    const cursor = query.cursor ? decodeCursor(query.cursor) : null;
    const rows = await this.database.sql<SavedRow[]>`
      select
        entity_type as "entityType",
        entity_public_id as "entityPublicId",
        created_at as "createdAt",
        id
      from saved_items
      where user_id = ${userId}
        and (${query.type ?? null}::saved_entity_type is null or entity_type = ${query.type ?? null})
        and (
          ${cursor?.createdAt ?? null}::timestamptz is null
          or created_at < ${cursor?.createdAt ?? null}::timestamptz
          or (created_at = ${cursor?.createdAt ?? null}::timestamptz and id < ${cursor?.id ?? null}::uuid)
        )
      order by created_at desc, id desc
      limit ${query.limit + 1}
    `;
    const page = rows.slice(0, query.limit);
    const items = await this.hydrateVisible(scope, page);
    return {
      items,
      nextCursor: rows.length > query.limit ? encodeCursor(page.at(-1)) : null,
    };
  }

  private async resolveVisible(
    scope: ViewerScope,
    entityType: SavedEntityType,
    publicId: string,
  ): Promise<boolean> {
    const hydrated = await this.hydrateVisible(scope, [
      {
        entityType,
        entityPublicId: publicId,
        createdAt: new Date(),
        id: publicId,
      },
    ]);
    return hydrated.length === 1;
  }

  private async hydrateVisible(scope: ViewerScope, rows: SavedRow[]): Promise<SavedItem[]> {
    const ids = (type: SavedEntityType) =>
      rows.filter((row) => row.entityType === type).map((row) => row.entityPublicId);

    const [posts, events, groups, organizations, campaigns] = await Promise.all([
      this.posts.getPostsByPublicIds(scope, ids('post')),
      this.events.getVisibleByPublicIds(scope, ids('event')),
      this.groups.getVisibleByPublicIds(scope, ids('group')),
      this.organizations.getVisibleByPublicIds(scope, ids('organization')),
      this.campaigns.getVisibleByPublicIds(scope, ids('campaign')),
    ]);

    const postById = new Map(posts.map((item) => [item.publicId, item]));
    const eventById = new Map(events.map((item) => [item.publicId, item]));
    const groupById = new Map(groups.map((item) => [item.publicId, item]));
    const organizationById = new Map(organizations.map((item) => [item.publicId, item]));
    const campaignById = new Map(campaigns.map((item) => [item.publicId, item]));

    const items: SavedItem[] = [];
    for (const row of rows) {
      const post = row.entityType === 'post' ? (postById.get(row.entityPublicId) ?? null) : null;
      const event = row.entityType === 'event' ? (eventById.get(row.entityPublicId) ?? null) : null;
      const group = row.entityType === 'group' ? (groupById.get(row.entityPublicId) ?? null) : null;
      const organization =
        row.entityType === 'organization'
          ? (organizationById.get(row.entityPublicId) ?? null)
          : null;
      const campaign =
        row.entityType === 'campaign' ? (campaignById.get(row.entityPublicId) ?? null) : null;
      const visible =
        (row.entityType === 'post' && post) ||
        (row.entityType === 'event' && event) ||
        (row.entityType === 'group' && group) ||
        (row.entityType === 'organization' && organization) ||
        (row.entityType === 'campaign' && campaign);
      if (!visible) {
        continue;
      }
      items.push({
        entityType: row.entityType,
        publicId: row.entityPublicId,
        savedAt: toIsoString(row.createdAt),
        post,
        event,
        group,
        organization,
        campaign,
      });
    }
    return items;
  }
}

function encodeCursor(row: SavedRow | undefined): string | null {
  if (!row) return null;
  return Buffer.from(
    JSON.stringify({
      v: CURSOR_VERSION,
      createdAt: toIsoString(row.createdAt),
      id: row.id,
    }),
  ).toString('base64url');
}

function decodeCursor(cursor: string): { createdAt: string; id: string } {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      v?: unknown;
      createdAt?: unknown;
      id?: unknown;
    };
    if (
      parsed.v !== CURSOR_VERSION ||
      typeof parsed.createdAt !== 'string' ||
      typeof parsed.id !== 'string'
    ) {
      throw new Error('invalid');
    }
    return { createdAt: parsed.createdAt, id: parsed.id };
  } catch {
    throw new HttpException(
      { code: 'SAVED_CURSOR_INVALID', message: 'Cursor is invalid' },
      HttpStatus.BAD_REQUEST,
    );
  }
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function savedNotFound(): HttpException {
  return new HttpException(
    { code: 'SAVED_ENTITY_NOT_FOUND', message: 'Saved entity is not available' },
    HttpStatus.NOT_FOUND,
  );
}
