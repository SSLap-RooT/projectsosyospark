import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  AssignAdminUserBadge,
  GrantAdminPremium,
  RemoveAdminUserPost,
  RevokeAdminPremium,
  SendAdminSystemMessage,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { z } from 'zod';
import { sql } from 'drizzle-orm';
import { avatarUrl } from '../auth/avatar-url.js';
import { BadgesService } from '../badges/badges.service.js';
import { auditScopeColumns } from '../common/audit-scope.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { PremiumService } from '../premium/premium.service.js';
import { PostsRepository } from '../posts/posts.repository.js';
import { SystemMessagesService } from '../system-messages/system-messages.service.js';
import { DATABASE_CLIENT } from '../tokens.js';
import { ModerationService } from './moderation.service.js';

type DetailRow = {
  id: string;
  email: string;
  status: 'active' | 'suspended' | 'disabled';
  account_kind: 'member' | 'business' | 'institution';
  created_at: Date | string;
  first_name: string;
  last_name: string;
  username: string;
  avatar_key: string | null;
  platform_role: 'standard_user' | 'district_admin' | 'province_admin' | 'super_admin';
  subscription_public_id: string | null;
  plan_public_id: string | null;
  plan_code: 'monthly' | 'yearly' | null;
  subscription_status: 'active' | 'expired' | 'cancelled' | null;
  starts_at: Date | string | null;
  expires_at: Date | string | null;
  grant_source: 'purchase' | 'admin' | 'google_play' | null;
  grant_reason: string | null;
};

type PostRow = {
  public_id: string;
  body: string | null;
  scope: 'province' | 'district';
  kind: 'standard' | 'repost' | 'poll';
  status: 'published' | 'deleted' | 'hidden';
  published_at: Date | string;
  deleted_at: Date | string | null;
  media_id: string | null;
  group_public_id: string | null;
  group_name: string | null;
  event_public_id: string | null;
  event_title: string | null;
  organization_public_id: string | null;
  organization_name: string | null;
};

@Injectable()
export class AdminUsersService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(ModerationService) private readonly moderation: ModerationService,
    @Inject(SystemMessagesService) private readonly systemMessages: SystemMessagesService,
    @Inject(PremiumService) private readonly premium: PremiumService,
    @Inject(BadgesService) private readonly badges: BadgesService,
    @Inject(PostsRepository) private readonly postRepository: PostsRepository,
  ) {}

  async detail(scope: ViewerScope, targetUserId: string) {
    const authorized = await this.authorizeTarget(scope, targetUserId);
    const [row] = await this.database.sql<DetailRow[]>`
      select u.id, u.email, u.status, u.account_kind, u.created_at,
        up.first_name, up.last_name, up.username, up.avatar_key,
        coalesce(role_assignment.role::text, 'standard_user') as platform_role,
        membership.public_id as subscription_public_id,
        membership.plan_public_id, membership.plan_code, membership.status as subscription_status,
        membership.starts_at, membership.expires_at, membership.grant_source, membership.grant_reason
      from users u
      join user_profiles up on up.user_id = u.id
      left join lateral (
        select pra.role
        from platform_role_assignments pra
        where pra.user_id = u.id and pra.active = true and pra.revoked_at is null
        order by case pra.role when 'super_admin' then 1 when 'province_admin' then 2 else 3 end
        limit 1
      ) role_assignment on true
      left join lateral (
        select ups.public_id, pp.public_id as plan_public_id, pp.code::text as plan_code,
          ups.status::text, ups.starts_at, ups.expires_at, ups.grant_source, ups.grant_reason
        from user_premium_subscriptions ups
        join premium_plans pp on pp.id = ups.plan_id
        where ups.user_id = u.id and ups.status = 'active' and ups.expires_at > now()
        order by ups.expires_at desc
        limit 1
      ) membership on true
      where u.id = ${targetUserId}
      limit 1
    `;
    if (!row) throw adminUserError('ADMIN_USER_NOT_FOUND', HttpStatus.NOT_FOUND);
    return {
      user: {
        publicId: row.id,
        email: row.email,
        firstName: row.first_name,
        lastName: row.last_name,
        username: row.username,
        avatarUrl: avatarUrl(row.id, row.avatar_key),
        accountStatus: row.status,
        accountKind: row.account_kind,
        role: row.platform_role,
        createdAt: iso(row.created_at),
        membership:
          row.subscription_public_id &&
          row.plan_public_id &&
          row.plan_code &&
          row.subscription_status &&
          row.starts_at &&
          row.expires_at
            ? {
                publicId: row.subscription_public_id,
                planPublicId: row.plan_public_id,
                planCode: row.plan_code,
                status: row.subscription_status,
                startsAt: iso(row.starts_at),
                expiresAt: iso(row.expires_at),
                source:
                  row.grant_source === 'google_play'
                    ? ('purchase' as const)
                    : (row.grant_source ?? 'purchase'),
                reason: row.grant_reason,
              }
            : null,
        badges: await this.badges.listForUser(targetUserId, true),
        activeSanctions: authorized.activeSanctions,
      },
    };
  }

  async sendSystemMessage(scope: ViewerScope, targetUserId: string, input: SendAdminSystemMessage) {
    await this.authorizeTarget(scope, targetUserId);
    await this.systemMessages.create({
      recipientUserId: targetUserId,
      actorUserId: scope.userId,
      templateKey: 'custom',
      subject: input.subject,
      body: input.body,
      metadata: { source: 'admin' },
    });
    return { ok: true as const };
  }

  async grantPremium(scope: ViewerScope, targetUserId: string, input: GrantAdminPremium) {
    await this.authorizeTarget(scope, targetUserId);
    await this.premium.grantByAdmin(scope.userId, targetUserId, input);
    return { ok: true as const };
  }

  async revokePremium(scope: ViewerScope, targetUserId: string, input: RevokeAdminPremium) {
    await this.authorizeTarget(scope, targetUserId);
    await this.premium.revokeByAdmin(scope.userId, targetUserId, input);
    return { ok: true as const };
  }

  async assignBadge(scope: ViewerScope, targetUserId: string, input: AssignAdminUserBadge) {
    await this.authorizeTarget(scope, targetUserId);
    return {
      badges: await this.badges.adminAssignToUser(
        scope,
        targetUserId,
        input.badgePublicId,
        input.reason,
      ),
    };
  }

  async removeBadge(scope: ViewerScope, targetUserId: string, badgePublicId: string) {
    await this.authorizeTarget(scope, targetUserId);
    return { badges: await this.badges.adminRemoveFromUser(scope, targetUserId, badgePublicId) };
  }

  async posts(scope: ViewerScope, targetUserId: string, limit: number, cursor?: string) {
    await this.authorizeTarget(scope, targetUserId);
    const decoded = cursor ? decodeCursor(cursor) : null;
    const cursorWhere = decoded
      ? this.database.sql`
          and (p.published_at < ${decoded.createdAt.toISOString()}
            or (p.published_at = ${decoded.createdAt.toISOString()} and p.public_id < ${decoded.publicId}::uuid))
        `
      : this.database.sql``;
    const rows = await this.database.sql<PostRow[]>`
      select p.public_id, p.body, p.scope::text, p.kind::text, p.status::text,
        p.published_at, p.deleted_at, media.id as media_id,
        g.public_id as group_public_id, g.name as group_name,
        e.public_id as event_public_id, e.title as event_title,
        o.public_id as organization_public_id, o.legal_name as organization_name
      from posts p
      left join groups g on g.id = p.group_id
      left join events e on e.id = p.event_id
      left join organizations o on o.id = p.organization_id
      left join lateral (
        select pm.id from post_media pm where pm.post_id = p.id order by pm.position asc limit 1
      ) media on true
      where p.author_user_id = ${targetUserId}
        ${cursorWhere}
      order by p.published_at desc, p.public_id desc
      limit ${limit + 1}
    `;
    const page = rows.slice(0, limit);
    return {
      posts: page.map((row) => ({
        publicId: row.public_id,
        body: row.body,
        scope: row.scope,
        kind: row.kind,
        status: row.status,
        publishedAt: iso(row.published_at),
        deletedAt: row.deleted_at ? iso(row.deleted_at) : null,
        mediaThumbnailUrl:
          row.media_id && row.status !== 'deleted'
            ? `/api/v1/posts/${row.public_id}/media/${row.media_id}`
            : null,
        group:
          row.group_public_id && row.group_name
            ? { publicId: row.group_public_id, name: row.group_name }
            : null,
        event:
          row.event_public_id && row.event_title
            ? { publicId: row.event_public_id, title: row.event_title }
            : null,
        organization:
          row.organization_public_id && row.organization_name
            ? { publicId: row.organization_public_id, name: row.organization_name }
            : null,
      })),
      nextCursor: rows.length > limit ? encodeCursor(page.at(-1)) : null,
    };
  }

  async removePost(
    scope: ViewerScope,
    targetUserId: string,
    postPublicId: string,
    input: RemoveAdminUserPost,
  ) {
    await this.authorizeTarget(scope, targetUserId);
    await this.database.db.transaction(async (tx) => {
      const removed = await this.postRepository.softDeletePost(
        tx,
        targetUserId,
        postPublicId,
        new Date(),
      );
      if (!removed) throw adminUserError('ADMIN_USER_POST_NOT_FOUND', HttpStatus.NOT_FOUND);
      await tx.execute(sql`
        insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (${scope.userId}, 'post.remove', 'post', ${postPublicId}, ${JSON.stringify({ targetUserId, reason: input.reason })}::jsonb, ${auditScopeColumns(sql, scope.userId)})
      `);
    });
    return { ok: true as const };
  }

  private async authorizeTarget(scope: ViewerScope, targetUserId: string) {
    return (await this.moderation.adminUser(scope, targetUserId)).user;
  }
}

function encodeCursor(row: PostRow | undefined): string | null {
  if (!row) return null;
  return Buffer.from(
    JSON.stringify({ createdAt: iso(row.published_at), publicId: row.public_id }),
  ).toString('base64url');
}

function decodeCursor(cursor: string): { createdAt: Date; publicId: string } {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
      createdAt?: unknown;
      publicId?: unknown;
    };
    if (typeof parsed.createdAt !== 'string' || typeof parsed.publicId !== 'string')
      throw new Error('Invalid cursor');
    const createdAt = new Date(parsed.createdAt);
    if (Number.isNaN(createdAt.getTime()) || !z.string().uuid().safeParse(parsed.publicId).success)
      throw new Error('Invalid cursor');
    return { createdAt, publicId: parsed.publicId };
  } catch {
    throw adminUserError('ADMIN_USER_POST_CURSOR_INVALID', HttpStatus.BAD_REQUEST);
  }
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function adminUserError(code: string, status: HttpStatus): HttpException {
  return new HttpException(
    { code, message: status === 404 ? 'Not found' : 'Request invalid' },
    status,
  );
}
