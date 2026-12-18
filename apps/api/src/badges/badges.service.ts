import {
  BADGE_IMAGE_MAX_BYTES,
  isFixedBadgeRequirement,
  requiresBadgeThreshold,
} from '@sosyospark/contracts';
import { refreshBadges } from './refresh-badges.js';
import { HttpException, HttpStatus, Inject, Injectable, type StreamableFile } from '@nestjs/common';
import type {
  BadgeCategory,
  BadgeDefinition,
  BadgeRequirementType,
  MemberBadge,
  CreateBadgeDefinitionRequest,
  UpdateBadgeDefinitionRequest,
  UserBadge,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { auditScopeColumns } from '../common/audit-scope.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { validateAndCleanImage } from '../posts/image-safety.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { DATABASE_CLIENT } from '../tokens.js';
import { createBadgeIconImage } from './badge-icon-image.js';
import { badgeIconUrl } from './badge-icon-url.js';

type BadgeDefinitionRow = {
  id: string;
  slug: string;
  category: BadgeCategory;
  name_tr: string;
  name_en: string;
  name_de: string;
  description_tr: string;
  description_en: string;
  description_de: string;
  sort_order: number;
  icon_key: string | null;
  active: boolean;
  requirement_type: BadgeRequirementType;
  requirement_threshold: number;
  created_at: Date | string;
  updated_at: Date | string;
};

type UserBadgeRow = BadgeDefinitionRow & {
  earned_at: Date | string;
  source: string;
};

const BADGE_ICON_MAX_BYTES = BADGE_IMAGE_MAX_BYTES;

@Injectable()
export class BadgesService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
  ) {}

  async listForUser(userId: string, includeInactive = false): Promise<UserBadge[]> {
    await refreshBadges(this.database, userId);
    const rows = await this.database.sql<UserBadgeRow[]>`
      select bd.id, bd.slug, bd.category, bd.name_tr, bd.name_en, bd.name_de,
        bd.description_tr, bd.description_en, bd.description_de, bd.sort_order,
        bd.icon_key, bd.active, bd.requirement_type, bd.requirement_threshold,
        bd.created_at, bd.updated_at, ub.earned_at, ub.source
      from user_badges ub
      join badge_definitions bd on bd.id = ub.badge_id
      where ub.user_id = ${userId} and (${includeInactive} or bd.active = true)
      order by bd.sort_order asc, ub.earned_at asc
    `;
    // Reporter authority is province-scoped and cannot be granted through generic manual badges.
    const reporters = await this.database.sql<{ slug: string; name: string; granted_at: Date }[]>`
      select p.slug, p.name, r.granted_at from local_reporters r
      join provinces p on p.id = r.province_id
      join user_locations ul on ul.user_id = r.user_id and ul.is_active = true and ul.province_id = r.province_id
      where r.user_id = ${userId} and r.status = 'active'
    `;
    return [
      ...rows.map(toUserBadge),
      ...reporters.map((r): UserBadge => ({
        slug: `reporter-${r.slug}`,
        category: 'community',
        name: {
          tr: `${r.name} SosyoSpark Muhabiri`,
          en: `${r.name} SosyoSpark Reporter`,
          de: `${r.name} SosyoSpark-Reporter`,
        },
        description: {
          tr: 'Bu ilde 10 farklı haberi onaylanan, haberlerini ön onaysız yayımlayabilen muhabir.',
          en: 'Reporter with 10 approved reports in this province. May publish without prior review.',
          de: 'Reporter mit 10 genehmigten Berichten in dieser Provinz. Darf ohne vorherige Prüfung veröffentlichen.',
        },
        earnedAt: iso(r.granted_at),
        source: 'local_news',
        iconUrl: null,
      })),
    ];
  }

  async evaluateAfterCheckIn(userId: string): Promise<void> {
    await this.evaluate(userId, 'event_attendance_count', await this.countPresent(userId));
    await this.evaluate(userId, 'verified_attendance_count', await this.countVerified(userId));
    await refreshBadges(this.database, userId);
  }

  async memberCatalogue(userId: string): Promise<MemberBadge[]> {
    const owned = await this.listForUser(userId);
    const rows = await this.database.sql<BadgeDefinitionRow[]>`
      select id, slug, category, name_tr, name_en, name_de, description_tr, description_en,
        description_de, sort_order, icon_key, active, requirement_type, requirement_threshold,
        created_at, updated_at
      from badge_definitions where active = true order by sort_order asc, created_at asc
    `;
    const badges: MemberBadge[] = rows.map((row) => {
      const badge = toDefinition(row);
      return {
        slug: badge.slug,
        category: badge.category,
        name: badge.name,
        description: badge.description,
        iconUrl: badge.iconUrl,
        earnedAt: owned.find((item) => item.slug === badge.slug)?.earnedAt ?? null,
        requirementType: badge.requirementType,
        requirementThreshold: badge.requirementThreshold,
      };
    });
    const reporter = owned.find((badge) => badge.source === 'local_news');
    badges.push({
      slug: reporter?.slug ?? 'local_reporter',
      category: 'community',
      name: reporter?.name ?? {
        tr: 'SosyoSpark Muhabiri',
        en: 'SosyoSpark Reporter',
        de: 'SosyoSpark-Reporter',
      },
      description: {
        tr: 'Kendi ilinde 10 farklı haberini onaylat. Muhabir yetkisi yönetim tarafından geri alınabilir.',
        en: 'Have 10 different reports approved in your province. Reporter authority may be revoked by management.',
        de: 'Lass 10 verschiedene Nachrichten in deiner Provinz genehmigen. Die Verwaltung kann die Reporterberechtigung entziehen.',
      },
      iconUrl: null,
      earnedAt: reporter?.earnedAt ?? null,
      requirementType: 'local_news_approved_count',
      requirementThreshold: 10,
    });
    return badges;
  }

  async evaluateAfterGroupChange(userId: string): Promise<void> {
    await this.evaluate(
      userId,
      'group_membership_count',
      await this.countActiveGroupMemberships(userId),
    );
    await this.evaluate(userId, 'group_created_count', await this.countFoundedGroups(userId));
  }

  async evaluateAfterFriendship(userId: string): Promise<void> {
    await this.evaluate(userId, 'friendship_count', await this.countFriendships(userId));
  }

  async evaluateAfterCampaignJoin(userId: string): Promise<void> {
    await this.evaluate(
      userId,
      'campaign_participation_count',
      await this.countCampaignParticipations(userId),
    );
  }

  async evaluateAfterCampaignRedeem(userId: string): Promise<void> {
    await this.evaluate(
      userId,
      'campaign_redeem_count',
      await this.countCampaignRedemptions(userId),
    );
  }

  async evaluateAfterPost(userId: string): Promise<void> {
    await this.evaluate(userId, 'post_count', await this.countPublishedPosts(userId));
    await refreshBadges(this.database, userId);
  }

  async adminList(scope: ViewerScope): Promise<BadgeDefinition[]> {
    this.assertAdmin(scope);
    const rows = await this.database.sql<BadgeDefinitionRow[]>`
      select id, slug, category, name_tr, name_en, name_de, description_tr, description_en,
        description_de, sort_order, icon_key, active, requirement_type, requirement_threshold,
        created_at, updated_at
      from badge_definitions
      order by sort_order asc, created_at asc
    `;
    return rows.map(toDefinition);
  }

  async adminCreate(
    scope: ViewerScope,
    input: CreateBadgeDefinitionRequest,
  ): Promise<BadgeDefinition> {
    this.assertAdmin(scope);
    const now = new Date().toISOString();
    try {
      const rows = await this.database.sql<BadgeDefinitionRow[]>`
        insert into badge_definitions (
          slug, category, name_tr, name_en, name_de, description_tr, description_en, description_de,
          sort_order, active, requirement_type, requirement_threshold, created_at, updated_at
        )
        values (
          ${input.slug}, ${input.category}, ${input.name.tr}, ${input.name.en}, ${input.name.de},
          ${input.description.tr}, ${input.description.en}, ${input.description.de},
          ${input.sortOrder ?? 100}, ${input.active ?? true}, ${input.requirementType},
          ${badgeThreshold(input.requirementType, input.requirementThreshold)}, ${now}, ${now}
        )
        returning id, slug, category, name_tr, name_en, name_de, description_tr, description_en,
          description_de, sort_order, icon_key, active, requirement_type, requirement_threshold,
          created_at, updated_at
      `;
      const row = rows[0];
      if (!row) throw badgeError('BADGE_CREATE_FAILED', HttpStatus.INTERNAL_SERVER_ERROR);
      return toDefinition(row);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw badgeError('BADGE_SLUG_TAKEN', HttpStatus.CONFLICT);
      }
      throw error;
    }
  }

  async adminUpdate(
    scope: ViewerScope,
    publicId: string,
    input: UpdateBadgeDefinitionRequest,
  ): Promise<BadgeDefinition> {
    this.assertAdmin(scope);
    const current = await this.findDefinition(publicId);
    if (!current) throw badgeError('BADGE_NOT_FOUND', HttpStatus.NOT_FOUND);
    const now = new Date().toISOString();
    const rows = await this.database.sql<BadgeDefinitionRow[]>`
      update badge_definitions
      set category = ${input.category ?? current.category},
        name_tr = ${input.name?.tr ?? current.name_tr},
        name_en = ${input.name?.en ?? current.name_en},
        name_de = ${input.name?.de ?? current.name_de},
        description_tr = ${input.description?.tr ?? current.description_tr},
        description_en = ${input.description?.en ?? current.description_en},
        description_de = ${input.description?.de ?? current.description_de},
        sort_order = ${input.sortOrder ?? current.sort_order},
        active = ${input.active ?? current.active},
        requirement_type = ${input.requirementType ?? current.requirement_type},
        requirement_threshold = ${badgeThreshold(
          input.requirementType ?? current.requirement_type,
          input.requirementThreshold ?? current.requirement_threshold,
        )},
        updated_at = ${now}
      where id = ${publicId}
      returning id, slug, category, name_tr, name_en, name_de, description_tr, description_en,
        description_de, sort_order, icon_key, active, requirement_type, requirement_threshold,
        created_at, updated_at
    `;
    const row = rows[0];
    if (!row) throw badgeError('BADGE_NOT_FOUND', HttpStatus.NOT_FOUND);
    return toDefinition(row);
  }

  async adminUploadIcon(
    scope: ViewerScope,
    publicId: string,
    body: Buffer,
    contentType: string | undefined,
  ): Promise<BadgeDefinition> {
    this.assertAdmin(scope);
    const current = await this.findDefinition(publicId);
    if (!current) throw badgeError('BADGE_NOT_FOUND', HttpStatus.NOT_FOUND);
    const declared = normalizeImageType(contentType);
    if (!declared) throw badgeError('BADGE_ICON_UNSUPPORTED_TYPE', HttpStatus.BAD_REQUEST);
    if (body.length === 0) throw badgeError('BADGE_ICON_EMPTY', HttpStatus.BAD_REQUEST);
    if (body.length > BADGE_ICON_MAX_BYTES) {
      throw badgeError('BADGE_ICON_TOO_LARGE', HttpStatus.PAYLOAD_TOO_LARGE);
    }
    // İçerik türü ile dosya imzası uyuşmazsa dönüştürmeye hiç girilmez.
    let safe: ReturnType<typeof validateAndCleanImage>;
    try {
      safe = validateAndCleanImage(body);
    } catch {
      throw badgeError('BADGE_ICON_INVALID_IMAGE', HttpStatus.BAD_REQUEST);
    }
    if (safe.mimeType !== declared) {
      throw badgeError('BADGE_ICON_CONTENT_TYPE_MISMATCH', HttpStatus.BAD_REQUEST);
    }
    // Tek biçim: yüklenen jpeg/png/webp girdisi webp'ye çevrilip öyle saklanır.
    let webp: Buffer;
    try {
      webp = (await createBadgeIconImage(body)).webp;
    } catch {
      throw badgeError('BADGE_ICON_INVALID_IMAGE', HttpStatus.BAD_REQUEST);
    }
    const key = this.storage.createBadgeImageKey(current.slug, 'webp');
    await this.storage.putObject({ key, body: webp, mimeType: 'image/webp' });
    const now = new Date().toISOString();
    const rows = await this.database.sql<BadgeDefinitionRow[]>`
      update badge_definitions
      set icon_key = ${key}, updated_at = ${now}
      where id = ${publicId}
      returning id, slug, category, name_tr, name_en, name_de, description_tr, description_en,
        description_de, sort_order, icon_key, active, requirement_type, requirement_threshold,
        created_at, updated_at
    `;
    if (current.icon_key && current.icon_key !== key) {
      await this.storage.deleteObject(current.icon_key).catch(() => undefined);
    }
    const row = rows[0];
    if (!row) throw badgeError('BADGE_NOT_FOUND', HttpStatus.NOT_FOUND);
    return toDefinition(row);
  }

  async adminAssignToUser(
    scope: ViewerScope,
    targetUserId: string,
    badgePublicId: string,
    reason?: string,
  ): Promise<UserBadge[]> {
    this.assertAdmin(scope);
    try {
      await this.database.sql.begin(async (sql) => {
        const [badge] = await sql<
          { id: string; slug: string; requirement_type: BadgeRequirementType }[]
        >`
          select id, slug, requirement_type from badge_definitions
          where id = ${badgePublicId} and active = true
          limit 1
        `;
        if (!badge) throw badgeError('BADGE_NOT_FOUND', HttpStatus.NOT_FOUND);
        // Uygunluk hesabıyla otomatik verilen rozetler elle atanamaz; aksi hâlde
        // bir sonraki yenileme bunları sessizce geri alırdı. Koşulsuz tür ise
        // tam tersine yalnızca elle atanır ve yenileme tarafından hiç dokunulmaz.
        if (isFixedBadgeRequirement(badge.requirement_type)) {
          throw badgeError('BADGE_AUTOMATIC_REQUIREMENT', HttpStatus.BAD_REQUEST);
        }
        const [target] = await sql<{ id: string }[]>`
          select id from users where id = ${targetUserId} limit 1
        `;
        if (!target) throw badgeError('BADGE_USER_NOT_FOUND', HttpStatus.NOT_FOUND);
        await sql`
          insert into user_badges (user_id, badge_id, source, reason_json)
          values (
            ${targetUserId}, ${badge.id}, 'manual_admin',
            ${JSON.stringify({ actorUserId: scope.userId, ...(reason ? { reason } : {}) })}::jsonb
          )
        `;
        await sql`
          insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
          values (
            ${scope.userId}, 'badge.assign', 'user', ${targetUserId},
            ${JSON.stringify({ badgePublicId, badgeSlug: badge.slug, ...(reason ? { reason } : {}) })}::jsonb,
            ${auditScopeColumns(sql, scope.userId)}
          )
        `;
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw badgeError('BADGE_ALREADY_ASSIGNED', HttpStatus.CONFLICT);
      throw error;
    }
    return this.listForUser(targetUserId, true);
  }

  async adminRemoveFromUser(
    scope: ViewerScope,
    targetUserId: string,
    badgePublicId: string,
  ): Promise<UserBadge[]> {
    this.assertAdmin(scope);
    await this.database.sql.begin(async (sql) => {
      const [assignment] = await sql<{ id: string; slug: string }[]>`
        select ub.id, bd.slug
        from user_badges ub
        join badge_definitions bd on bd.id = ub.badge_id
        where ub.user_id = ${targetUserId}
          and bd.id = ${badgePublicId}
        for update of ub
      `;
      if (!assignment) throw badgeError('BADGE_ASSIGNMENT_NOT_REMOVABLE', HttpStatus.CONFLICT);
      await sql`
        delete from user_badges ub
        where ub.id = ${assignment.id}
      `;
      await sql`
        insert into admin_audit_events (actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (
          ${scope.userId}, 'badge.remove', 'user', ${targetUserId},
          ${JSON.stringify({ badgePublicId, badgeSlug: assignment.slug })}::jsonb,
          ${auditScopeColumns(sql, scope.userId)}
        )
      `;
    });
    return this.listForUser(targetUserId, true);
  }

  async iconContent(slug: string): Promise<{ file: StreamableFile; contentType: string }> {
    const rows = await this.database.sql<{ icon_key: string | null }[]>`
      select icon_key from badge_definitions where slug = ${slug} and active = true limit 1
    `;
    const key = rows[0]?.icon_key;
    if (!key) throw badgeError('BADGE_ICON_NOT_FOUND', HttpStatus.NOT_FOUND);
    return this.storage.getObject(key);
  }

  async adminIconContent(scope: ViewerScope, publicId: string) {
    this.assertAdmin(scope);
    const row = await this.findDefinition(publicId);
    if (!row?.icon_key) throw badgeError('BADGE_ICON_NOT_FOUND', HttpStatus.NOT_FOUND);
    return this.storage.getObject(row.icon_key);
  }

  private async evaluate(userId: string, type: BadgeRequirementType, count: number): Promise<void> {
    const rows = await this.database.sql<{ slug: string; requirement_threshold: number }[]>`
      select slug, requirement_threshold
      from badge_definitions
      where active = true and requirement_type = ${type}
    `;
    for (const row of rows) {
      if (count >= row.requirement_threshold) {
        await this.award(userId, row.slug, type, { count });
      }
    }
  }

  private async award(
    userId: string,
    slug: string,
    source: string,
    reason: Record<string, unknown>,
  ): Promise<void> {
    await this.database.sql`
      insert into user_badges (user_id, badge_id, source, reason_json)
      select ${userId}, id, ${source}, ${JSON.stringify(reason)}::jsonb
      from badge_definitions
      where slug = ${slug} and active = true
      on conflict (user_id, badge_id) do nothing
    `;
  }

  private async findDefinition(publicId: string): Promise<BadgeDefinitionRow | null> {
    const rows = await this.database.sql<BadgeDefinitionRow[]>`
      select id, slug, category, name_tr, name_en, name_de, description_tr, description_en,
        description_de, sort_order, icon_key, active, requirement_type, requirement_threshold,
        created_at, updated_at
      from badge_definitions
      where id = ${publicId}
      limit 1
    `;
    return rows[0] ?? null;
  }

  private assertAdmin(scope: ViewerScope) {
    if (scope.platformRole === 'standard_user') {
      throw badgeError('ADMIN_FORBIDDEN', HttpStatus.FORBIDDEN);
    }
  }

  private async countPresent(userId: string): Promise<number> {
    const rows = await this.database.sql<{ count: string }[]>`
      select count(distinct ep.event_id)::text as count
      from event_check_ins eci
      join event_participations ep on ep.id = eci.participation_id
      where ep.user_id = ${userId}
        and eci.attendance_level in ('self_present', 'verified')
    `;
    return Number(rows[0]?.count ?? 0);
  }

  private async countVerified(userId: string): Promise<number> {
    const rows = await this.database.sql<{ count: string }[]>`
      select count(distinct ep.event_id)::text as count
      from event_check_ins eci
      join event_participations ep on ep.id = eci.participation_id
      where ep.user_id = ${userId}
        and ep.status = 'checked_in' and eci.event_id = ep.event_id
        and eci.verified_at is not null
        and eci.verification_source::text in ('event_qr', 'event_code', 'organizer', 'ticket_scan', 'gps')
        and eci.attendance_level = 'verified'
    `;
    return Number(rows[0]?.count ?? 0);
  }

  private async countActiveGroupMemberships(userId: string): Promise<number> {
    const rows = await this.database.sql<{ count: string }[]>`
      select count(*)::text as count
      from group_memberships
      where user_id = ${userId} and status = 'active'
    `;
    return Number(rows[0]?.count ?? 0);
  }

  private async countFoundedGroups(userId: string): Promise<number> {
    const rows = await this.database.sql<{ count: string }[]>`
      select count(*)::text as count
      from groups
      where creator_user_id = ${userId}
        and status in ('draft', 'pending_approval', 'active', 'changes_requested')
    `;
    return Number(rows[0]?.count ?? 0);
  }

  private async countFriendships(userId: string): Promise<number> {
    const rows = await this.database.sql<{ count: string }[]>`
      select count(*)::text as count
      from friendships
      where user_low_id = ${userId} or user_high_id = ${userId}
    `;
    return Number(rows[0]?.count ?? 0);
  }

  private async countCampaignParticipations(userId: string): Promise<number> {
    const rows = await this.database.sql<{ count: string }[]>`
      select count(*)::text as count
      from promo_campaign_participations
      where user_id = ${userId} and status in ('issued', 'redeemed')
    `;
    return Number(rows[0]?.count ?? 0);
  }

  private async countCampaignRedemptions(userId: string): Promise<number> {
    const rows = await this.database.sql<{ count: string }[]>`
      select count(*)::text as count
      from promo_campaign_participations
      where user_id = ${userId} and status = 'redeemed'
    `;
    return Number(rows[0]?.count ?? 0);
  }

  private async countPublishedPosts(userId: string): Promise<number> {
    const rows = await this.database.sql<{ count: string }[]>`
      select count(*)::text as count
      from posts
      where author_user_id = ${userId}
        and status = 'published'
        and group_id is null
        and organization_id is null
    `;
    return Number(rows[0]?.count ?? 0);
  }
}

function toUserBadge(row: UserBadgeRow): UserBadge {
  return {
    slug: row.slug,
    category: row.category,
    name: { tr: row.name_tr, en: row.name_en, de: row.name_de },
    description: {
      tr: row.description_tr,
      en: row.description_en,
      de: row.description_de,
    },
    earnedAt: iso(row.earned_at),
    source: row.source,
    iconUrl: badgeIconUrl(row.slug, row.icon_key),
  };
}

/**
 * Rozet tanımındaki eşiği normalize eder.
 *
 * Otomatik (sabit) türlerde ve koşulsuz türde sayı anlamsızdır; ikisi de 1
 * olarak saklanır. Aksi hâlde elle verilen bir rozet, hiç kullanılmayan bir
 * eşik değeri taşır ve yönetim panelinde yanıltıcı bir "gereken sayı" gösterir.
 */
function badgeThreshold(type: BadgeRequirementType, threshold: number | undefined): number {
  // Kontrat, sayıya bağlı türlerde eşiği zaten zorunlu tutar; buradaki `?? 1`
  // yalnızca doğrudan servis çağıran kodlar için güvenli bir tabandır.
  return requiresBadgeThreshold(type) ? (threshold ?? 1) : 1;
}

function toDefinition(row: BadgeDefinitionRow): BadgeDefinition {
  return {
    publicId: row.id,
    slug: row.slug,
    category: row.category,
    name: { tr: row.name_tr, en: row.name_en, de: row.name_de },
    description: {
      tr: row.description_tr,
      en: row.description_en,
      de: row.description_de,
    },
    sortOrder: row.sort_order,
    active: row.active,
    requirementType: row.requirement_type,
    requirementThreshold: row.requirement_threshold,
    iconUrl: row.active
      ? badgeIconUrl(row.slug, row.icon_key)
      : badgeIconUrl(row.id, row.icon_key, '/api/v1/admin/badges'),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function normalizeImageType(value: string | undefined) {
  const type = value?.toLowerCase();
  if (type === 'image/jpeg' || type === 'image/png' || type === 'image/webp') return type;
  return null;
}

function isUniqueViolation(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}

function badgeError(code: string, status: HttpStatus) {
  return new HttpException({ code, message: code }, status);
}
