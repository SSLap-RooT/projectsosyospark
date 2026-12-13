import { HttpException, HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type {
  CreateShowcaseItemRequest,
  MyShowcaseItemsResponse,
  ShowcaseItemDetail,
  ShowcaseItemResponse,
  ShowcaseItemsResponse,
  UpdateShowcaseItemRequest,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { avatarUrl } from '../auth/avatar-url.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { createOptimizedPlatformImage } from '../posts/image-derivatives.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { PremiumService } from '../premium/premium.service.js';
import { DATABASE_CLIENT } from '../tokens.js';
import { inspectShowcaseContent } from './showcase-content-policy.js';
import type { ViewerScope } from '../locations/viewer-scope.js';

export function showcaseError(
  code: string,
  status = HttpStatus.BAD_REQUEST,
  message = code,
): never {
  throw new HttpException({ code, message }, status);
}

interface ShowcaseItemRow {
  id: string;
  public_id: string;
  owner_user_id: string;
  title: string;
  description: string;
  item_type: 'second_hand' | 'handmade' | 'new_unused';
  price_kurus: string;
  status: 'draft' | 'active' | 'reserved' | 'sold' | 'archived' | 'removed';
  province_id: string;
  province_name: string;
  district_id: string;
  district_name: string;
  delivery_method: 'in_person' | 'shipping' | 'negotiable';
  created_at: Date | string;
  updated_at: Date | string;
  owner_username?: string;
  owner_display_name?: string;
  owner_avatar_key?: string | null;
  owner_created_at?: Date | string;
  cover_image_key?: string | null;
  cover_image_id?: string | null;
  image_count?: number | string;
}

interface ShowcaseImageRow {
  id: string;
  item_id: string;
  image_key: string;
  sort_order: number;
  created_at: Date | string;
}

@Injectable()
export class ShowcaseService {
  private readonly logger = new Logger(ShowcaseService.name);

  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
    @Inject(PremiumService) private readonly premium: PremiumService,
    @Inject(ModerationService) private readonly moderation: ModerationService,
  ) {}

  private async assertMemberAccount(userId: string): Promise<void> {
    const [user] = await this.database.sql<{ account_kind: string }[]>`
      select account_kind from users where id = ${userId} limit 1
    `;
    if (!user || user.account_kind !== 'member') {
      throw showcaseError(
        'SHOWCASE_MEMBER_ONLY',
        HttpStatus.FORBIDDEN,
        'Showcase is only available for member accounts',
      );
    }
  }

  async createItem(
    scope: ViewerScope,
    input: CreateShowcaseItemRequest,
  ): Promise<ShowcaseItemResponse> {
    await this.assertMemberAccount(scope.userId);
    await this.moderation.assertMutationAllowed(scope.userId, 'showcase');

    const accessState = await this.premium.getShowcaseAccessState(scope.userId);
    if (accessState !== 'active') {
      throw showcaseError(
        'SHOWCASE_PREMIUM_REQUIRED',
        HttpStatus.FORBIDDEN,
        'Active Premium membership required to create showcase items',
      );
    }

    const entitlements = await this.premium.entitlements(scope.userId);
    if (!entitlements.showcaseEnabled) {
      throw showcaseError(
        'SHOWCASE_DISABLED',
        HttpStatus.FORBIDDEN,
        'Showcase feature is currently disabled',
      );
    }

    const violation = inspectShowcaseContent(input.title, input.description);
    if (violation) {
      this.logger.warn(
        `Showcase content violation on create by user ${scope.userId}: ${violation.matchedTerm}`,
      );
      throw showcaseError(
        'SHOWCASE_PROHIBITED_CONTENT',
        HttpStatus.FORBIDDEN,
        'Showcase item contains prohibited content',
      );
    }

    // Resolve and verify province and district
    let provinceId = input.provinceId;
    let districtId = input.districtId;

    if (!provinceId || !districtId) {
      const [userProf] = await this.database.sql<
        { province_id: string | null; district_id: string | null }[]
      >`
        select province_id, district_id from user_profiles where user_id = ${scope.userId} limit 1
      `;
      if (!userProf?.province_id || !userProf?.district_id) {
        throw showcaseError(
          'SHOWCASE_LOCATION_REQUIRED',
          HttpStatus.BAD_REQUEST,
          'Location required to create showcase item',
        );
      }
      provinceId = userProf.province_id;
      districtId = userProf.district_id;
    }

    const [loc] = await this.database.sql<{ p_id: string; d_id: string }[]>`
      select p.id as p_id, d.id as d_id
      from provinces p
      join districts d on d.province_id = p.id
      where p.id = ${provinceId} and d.id = ${districtId}
      limit 1
    `;
    if (!loc) {
      throw showcaseError(
        'SHOWCASE_LOCATION_INVALID',
        HttpStatus.BAD_REQUEST,
        'Invalid province or district',
      );
    }

    const [row] = await this.database.sql<ShowcaseItemRow[]>`
      insert into showcase_items (
        owner_user_id, title, description, item_type, price_kurus,
        province_id, district_id, delivery_method, status
      )
      values (
        ${scope.userId}, ${input.title}, ${input.description}, ${input.itemType},
        ${input.priceKurus}, ${provinceId}, ${districtId},
        ${input.deliveryMethod}, 'draft'
      )
      returning id, public_id, owner_user_id, title, description, item_type,
        price_kurus::text, status, province_id, district_id, delivery_method,
        created_at, updated_at
    `;

    if (!row) {
      throw showcaseError('SHOWCASE_CREATE_FAILED', HttpStatus.INTERNAL_SERVER_ERROR);
    }

    return this.getItemDetail(scope, row.public_id);
  }

  async getMyItems(scope: ViewerScope): Promise<MyShowcaseItemsResponse> {
    await this.assertMemberAccount(scope.userId);
    const accessState = await this.premium.getShowcaseAccessState(scope.userId);

    const rows = await this.database.sql<ShowcaseItemRow[]>`
      select si.id, si.public_id, si.owner_user_id, si.title, si.description,
        si.item_type, si.price_kurus::text, si.status, si.province_id,
        p.name as province_name, si.district_id, d.name as district_name,
        si.delivery_method, si.created_at, si.updated_at,
        (
          select sii.id from showcase_item_images sii
          where sii.item_id = si.id
          order by sii.sort_order asc limit 1
        ) as cover_image_id,
        (
          select count(*)::int from showcase_item_images sii
          where sii.item_id = si.id
        ) as image_count
      from showcase_items si
      join provinces p on p.id = si.province_id
      join districts d on d.id = si.district_id
      where si.owner_user_id = ${scope.userId}
        and si.status <> 'removed'
      order by si.created_at desc
    `;

    const activeCount = rows.filter((r) => r.status === 'active' || r.status === 'reserved').length;

    return {
      items: rows.map((r) => ({
        publicId: r.public_id,
        title: r.title,
        itemType: r.item_type,
        priceKurus: r.price_kurus,
        status: r.status,
        deliveryMethod: r.delivery_method,
        coverImageUrl: r.cover_image_id
          ? `/api/v1/showcase/items/${r.public_id}/images/${r.cover_image_id}`
          : null,
        location: {
          provinceId: r.province_id,
          provinceName: r.province_name,
          districtId: r.district_id,
          districtName: r.district_name,
        },
        imageCount: Number(r.image_count ?? 0),
        createdAt: iso(r.created_at),
      })),
      activeCount,
      maxActiveAllowed: 10,
      accessState,
    };
  }

  async getPublicItems(scope: ViewerScope, targetUsername: string): Promise<ShowcaseItemsResponse> {
    const [targetUser] = await this.database.sql<
      { id: string; username: string; account_kind: string }[]
    >`
      select u.id, up.username, u.account_kind
      from users u
      join user_profiles up on up.user_id = u.id
      where lower(up.username) = lower(${targetUsername})
      limit 1
    `;

    if (!targetUser || targetUser.account_kind !== 'member') {
      return { items: [], totalCount: 0, isOwner: false, accessState: 'expired' };
    }

    const isOwner = targetUser.id === scope.userId;

    // Check blocks
    if (!isOwner) {
      const [block] = await this.database.sql<{ blocker_user_id: string }[]>`
        select blocker_user_id from user_blocks
        where (blocker_user_id = ${scope.userId} and blocked_user_id = ${targetUser.id})
           or (blocker_user_id = ${targetUser.id} and blocked_user_id = ${scope.userId})
        limit 1
      `;
      if (block) {
        return { items: [], totalCount: 0, isOwner: false, accessState: 'expired' };
      }
    }

    const accessState = await this.premium.getShowcaseAccessState(targetUser.id);

    // If not owner and access is expired, show empty list (grace period still shows items!)
    if (!isOwner && accessState === 'expired') {
      return { items: [], totalCount: 0, isOwner, accessState };
    }

    const statusFilter = isOwner
      ? this.database.sql`si.status <> 'removed'`
      : this.database.sql`si.status in ('active', 'reserved', 'sold')`;

    const rows = await this.database.sql<ShowcaseItemRow[]>`
      select si.id, si.public_id, si.owner_user_id, si.title, si.description,
        si.item_type, si.price_kurus::text, si.status, si.province_id,
        p.name as province_name, si.district_id, d.name as district_name,
        si.delivery_method, si.created_at, si.updated_at,
        (
          select sii.id from showcase_item_images sii
          where sii.item_id = si.id
          order by sii.sort_order asc limit 1
        ) as cover_image_id
      from showcase_items si
      join provinces p on p.id = si.province_id
      join districts d on d.id = si.district_id
      where si.owner_user_id = ${targetUser.id}
        and ${statusFilter}
      order by
        case si.status when 'active' then 1 when 'reserved' then 2 when 'sold' then 3 else 4 end,
        si.created_at desc
    `;

    return {
      items: rows.map((r) => ({
        publicId: r.public_id,
        title: r.title,
        itemType: r.item_type,
        priceKurus: r.price_kurus,
        status: r.status,
        deliveryMethod: r.delivery_method,
        coverImageUrl: r.cover_image_id
          ? `/api/v1/showcase/items/${r.public_id}/images/${r.cover_image_id}`
          : null,
        location: {
          provinceId: r.province_id,
          provinceName: r.province_name,
          districtId: r.district_id,
          districtName: r.district_name,
        },
        createdAt: iso(r.created_at),
      })),
      totalCount: rows.length,
      isOwner,
      accessState,
    };
  }

  async getItemDetail(scope: ViewerScope, publicId: string): Promise<ShowcaseItemResponse> {
    const [row] = await this.database.sql<ShowcaseItemRow[]>`
      select si.id, si.public_id, si.owner_user_id, si.title, si.description,
        si.item_type, si.price_kurus::text, si.status, si.province_id,
        p.name as province_name, si.district_id, d.name as district_name,
        si.delivery_method, si.created_at, si.updated_at,
        up.username as owner_username,
        coalesce(nullif(btrim(up.first_name || ' ' || coalesce(up.last_name, '')), ''), up.username) as owner_display_name,
        up.avatar_key as owner_avatar_key,
        u.created_at as owner_created_at
      from showcase_items si
      join users u on u.id = si.owner_user_id
      join user_profiles up on up.user_id = u.id
      join provinces p on p.id = si.province_id
      join districts d on d.id = si.district_id
      where si.public_id = ${publicId}
      limit 1
    `;

    if (!row) {
      throw showcaseError(
        'SHOWCASE_ITEM_NOT_FOUND',
        HttpStatus.NOT_FOUND,
        'Showcase item not found',
      );
    }

    const isOwner = row.owner_user_id === scope.userId;

    if (!isOwner) {
      if (row.status === 'draft' || row.status === 'archived' || row.status === 'removed') {
        throw showcaseError(
          'SHOWCASE_ITEM_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Showcase item not found',
        );
      }

      // Check owner access state
      const ownerAccessState = await this.premium.getShowcaseAccessState(row.owner_user_id);
      if (ownerAccessState === 'expired') {
        throw showcaseError(
          'SHOWCASE_ITEM_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Showcase item not found',
        );
      }

      // Check blocks
      const [block] = await this.database.sql<{ blocker_user_id: string }[]>`
        select blocker_user_id from user_blocks
        where (blocker_user_id = ${scope.userId} and blocked_user_id = ${row.owner_user_id})
           or (blocker_user_id = ${row.owner_user_id} and blocked_user_id = ${scope.userId})
        limit 1
      `;
      if (block) {
        throw showcaseError(
          'SHOWCASE_ITEM_NOT_FOUND',
          HttpStatus.NOT_FOUND,
          'Showcase item not found',
        );
      }
    }

    const imageRows = await this.database.sql<ShowcaseImageRow[]>`
      select id, item_id, image_key, sort_order, created_at
      from showcase_item_images
      where item_id = ${row.id}
      order by sort_order asc
    `;

    const images = imageRows.map((img) => ({
      id: img.id,
      imageKey: img.image_key,
      imageUrl: `/api/v1/showcase/items/${row.public_id}/images/${img.id}`,
      sortOrder: img.sort_order,
      createdAt: iso(img.created_at),
    }));

    // Check canMessage and existing conversation
    let canMessage = false;
    let conversationPublicId: string | null = null;

    if (!isOwner && row.status === 'active') {
      canMessage = true;
      const [conv] = await this.database.sql<{ public_id: string }[]>`
        select public_id from showcase_conversations
        where item_id = ${row.id} and buyer_user_id = ${scope.userId}
        limit 1
      `;
      conversationPublicId = conv?.public_id ?? null;
    } else if (!isOwner && (row.status === 'reserved' || row.status === 'sold')) {
      const [conv] = await this.database.sql<{ public_id: string }[]>`
        select public_id from showcase_conversations
        where item_id = ${row.id} and buyer_user_id = ${scope.userId}
        limit 1
      `;
      conversationPublicId = conv?.public_id ?? null;
    }

    const initials = (row.owner_display_name || row.owner_username || 'U')
      .slice(0, 2)
      .toUpperCase();

    const detail: ShowcaseItemDetail = {
      publicId: row.public_id,
      title: row.title,
      description: row.description,
      itemType: row.item_type,
      priceKurus: row.price_kurus,
      status: row.status,
      deliveryMethod: row.delivery_method,
      images,
      location: {
        provinceId: row.province_id,
        provinceName: row.province_name,
        districtId: row.district_id,
        districtName: row.district_name,
      },
      owner: {
        username: row.owner_username ?? 'user',
        displayName: row.owner_display_name ?? 'User',
        avatarUrl: avatarUrl(row.owner_user_id, row.owner_avatar_key),
        avatarInitials: initials,
        memberSince: iso(row.owner_created_at ?? new Date()),
      },
      isOwner,
      canMessage,
      conversationPublicId,
      createdAt: iso(row.created_at),
      updatedAt: iso(row.updated_at),
    };

    return { item: detail };
  }

  async updateItem(
    scope: ViewerScope,
    publicId: string,
    input: UpdateShowcaseItemRequest,
  ): Promise<ShowcaseItemResponse> {
    await this.assertMemberAccount(scope.userId);
    await this.moderation.assertMutationAllowed(scope.userId, 'showcase');

    const accessState = await this.premium.getShowcaseAccessState(scope.userId);
    if (accessState !== 'active') {
      throw showcaseError(
        'SHOWCASE_PREMIUM_REQUIRED',
        HttpStatus.FORBIDDEN,
        'Active Premium required to edit showcase items',
      );
    }

    const [item] = await this.database.sql<
      { id: string; status: string; title: string; description: string }[]
    >`
      select id, status, title, description from showcase_items
      where public_id = ${publicId} and owner_user_id = ${scope.userId}
      limit 1
    `;

    if (!item) {
      throw showcaseError('SHOWCASE_ITEM_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    if (item.status === 'removed' || item.status === 'sold') {
      throw showcaseError(
        'SHOWCASE_INVALID_STATE',
        HttpStatus.BAD_REQUEST,
        'Cannot edit sold or removed item',
      );
    }

    const nextTitle = input.title ?? item.title;
    const nextDescription = input.description ?? item.description;

    if (input.title || input.description) {
      const violation = inspectShowcaseContent(nextTitle, nextDescription);
      if (violation) {
        this.logger.warn(
          `Showcase content violation on update by user ${scope.userId}: ${violation.matchedTerm}`,
        );
        throw showcaseError(
          'SHOWCASE_PROHIBITED_CONTENT',
          HttpStatus.FORBIDDEN,
          'Showcase item contains prohibited content',
        );
      }
    }

    if (input.provinceId && input.districtId) {
      const [loc] = await this.database.sql<{ p_id: string }[]>`
        select p.id as p_id from provinces p
        join districts d on d.province_id = p.id
        where p.id = ${input.provinceId} and d.id = ${input.districtId}
        limit 1
      `;
      if (!loc) {
        throw showcaseError(
          'SHOWCASE_LOCATION_INVALID',
          HttpStatus.BAD_REQUEST,
          'Invalid location',
        );
      }
    }

    await this.database.sql`
      update showcase_items set
        title = coalesce(${input.title ?? null}, title),
        description = coalesce(${input.description ?? null}, description),
        item_type = coalesce(${input.itemType ?? null}, item_type),
        price_kurus = coalesce(${input.priceKurus ?? null}, price_kurus),
        delivery_method = coalesce(${input.deliveryMethod ?? null}, delivery_method),
        province_id = coalesce(${input.provinceId ?? null}, province_id),
        district_id = coalesce(${input.districtId ?? null}, district_id),
        updated_at = now()
      where id = ${item.id}
    `;

    return this.getItemDetail(scope, publicId);
  }

  async publishItem(scope: ViewerScope, publicId: string): Promise<ShowcaseItemResponse> {
    await this.assertMemberAccount(scope.userId);
    await this.moderation.assertMutationAllowed(scope.userId, 'showcase');

    const accessState = await this.premium.getShowcaseAccessState(scope.userId);
    if (accessState !== 'active') {
      throw showcaseError(
        'SHOWCASE_PREMIUM_REQUIRED',
        HttpStatus.FORBIDDEN,
        'Active Premium required to publish items',
      );
    }

    await this.database.sql.begin(async (sql) => {
      // Transactional advisory lock for concurrency quota
      await sql`select pg_advisory_xact_lock(hashtext(${`showcase-quota:${scope.userId}`}))`;

      const [item] = await sql<
        { id: string; status: string; title: string; description: string }[]
      >`
        select id, status, title, description from showcase_items
        where public_id = ${publicId} and owner_user_id = ${scope.userId}
        for update
      `;

      if (!item) {
        throw showcaseError('SHOWCASE_ITEM_NOT_FOUND', HttpStatus.NOT_FOUND);
      }

      if (item.status === 'active') {
        return;
      }

      if (item.status === 'removed') {
        throw showcaseError(
          'SHOWCASE_INVALID_STATE',
          HttpStatus.BAD_REQUEST,
          'Removed item cannot be published',
        );
      }

      // Check content policy
      const violation = inspectShowcaseContent(item.title, item.description);
      if (violation) {
        this.logger.warn(
          `Showcase content violation on publish by user ${scope.userId}: ${violation.matchedTerm}`,
        );
        throw showcaseError(
          'SHOWCASE_PROHIBITED_CONTENT',
          HttpStatus.FORBIDDEN,
          'Item contains prohibited content',
        );
      }

      // Must have at least 1 image
      const [imgRow] = await sql<{ imgCount: number }[]>`
        select count(*)::int as "imgCount" from showcase_item_images where item_id = ${item.id}
      `;
      if ((imgRow?.imgCount ?? 0) === 0) {
        throw showcaseError(
          'SHOWCASE_IMAGE_REQUIRED',
          HttpStatus.BAD_REQUEST,
          'At least one image is required to publish item',
        );
      }

      // 10 active/reserved limit
      const [countRow] = await sql<{ count: number }[]>`
        select count(*)::int as count from showcase_items
        where owner_user_id = ${scope.userId} and status in ('active', 'reserved')
      `;

      if ((countRow?.count ?? 0) >= 10) {
        throw showcaseError(
          'SHOWCASE_ACTIVE_LIMIT_REACHED',
          HttpStatus.CONFLICT,
          'Maximum 10 active or reserved items allowed',
        );
      }

      await sql`
        update showcase_items set status = 'active', updated_at = now()
        where id = ${item.id}
      `;
    });

    return this.getItemDetail(scope, publicId);
  }

  async reserveItem(scope: ViewerScope, publicId: string): Promise<ShowcaseItemResponse> {
    await this.assertMemberAccount(scope.userId);
    await this.moderation.assertMutationAllowed(scope.userId, 'showcase');

    // Rule 1: reserve is NOT allowed during grace period or if expired
    const accessState = await this.premium.getShowcaseAccessState(scope.userId);
    if (accessState !== 'active') {
      throw showcaseError(
        'SHOWCASE_PREMIUM_REQUIRED',
        HttpStatus.FORBIDDEN,
        'Active Premium required to reserve items',
      );
    }

    const [item] = await this.database.sql<{ id: string; status: string }[]>`
      select id, status from showcase_items
      where public_id = ${publicId} and owner_user_id = ${scope.userId}
      limit 1
    `;

    if (!item) {
      throw showcaseError('SHOWCASE_ITEM_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    if (item.status !== 'active') {
      throw showcaseError(
        'SHOWCASE_INVALID_STATE',
        HttpStatus.BAD_REQUEST,
        'Only active items can be reserved',
      );
    }

    await this.database.sql`
      update showcase_items set status = 'reserved', updated_at = now()
      where id = ${item.id}
    `;

    return this.getItemDetail(scope, publicId);
  }

  async soldItem(scope: ViewerScope, publicId: string): Promise<ShowcaseItemResponse> {
    await this.assertMemberAccount(scope.userId);

    // Sold is allowed even if premium is expired or in grace
    const [item] = await this.database.sql<{ id: string; status: string }[]>`
      select id, status from showcase_items
      where public_id = ${publicId} and owner_user_id = ${scope.userId}
      limit 1
    `;

    if (!item) {
      throw showcaseError('SHOWCASE_ITEM_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    if (item.status === 'removed' || item.status === 'archived') {
      throw showcaseError(
        'SHOWCASE_INVALID_STATE',
        HttpStatus.BAD_REQUEST,
        'Cannot mark removed or archived item as sold',
      );
    }

    await this.database.sql`
      update showcase_items set status = 'sold', updated_at = now()
      where id = ${item.id}
    `;

    return this.getItemDetail(scope, publicId);
  }

  async archiveItem(scope: ViewerScope, publicId: string): Promise<ShowcaseItemResponse> {
    await this.assertMemberAccount(scope.userId);

    // Archive is allowed even if premium is expired or in grace
    const [item] = await this.database.sql<{ id: string; status: string }[]>`
      select id, status from showcase_items
      where public_id = ${publicId} and owner_user_id = ${scope.userId}
      limit 1
    `;

    if (!item) {
      throw showcaseError('SHOWCASE_ITEM_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    if (item.status === 'removed') {
      throw showcaseError(
        'SHOWCASE_INVALID_STATE',
        HttpStatus.BAD_REQUEST,
        'Cannot archive removed item',
      );
    }

    await this.database.sql`
      update showcase_items set status = 'archived', updated_at = now()
      where id = ${item.id}
    `;

    return this.getItemDetail(scope, publicId);
  }

  async deleteItem(scope: ViewerScope, publicId: string): Promise<{ ok: true }> {
    await this.archiveItem(scope, publicId);
    return { ok: true };
  }

  async addImage(
    scope: ViewerScope,
    publicId: string,
    fileBody: Buffer,
    declaredMimeType?: string,
  ) {
    await this.assertMemberAccount(scope.userId);
    await this.moderation.assertMutationAllowed(scope.userId, 'showcase');

    const accessState = await this.premium.getShowcaseAccessState(scope.userId);
    if (accessState !== 'active') {
      throw showcaseError(
        'SHOWCASE_PREMIUM_REQUIRED',
        HttpStatus.FORBIDDEN,
        'Active Premium required to upload images',
      );
    }

    let optimized: Awaited<ReturnType<typeof createOptimizedPlatformImage>>;
    try {
      optimized = await createOptimizedPlatformImage(fileBody, { maxEdge: 1600 });
    } catch (error) {
      throw showcaseError(
        error instanceof Error ? error.message : 'MEDIA_INVALID',
        HttpStatus.BAD_REQUEST,
        'Invalid or unsupported image',
      );
    }

    if (declaredMimeType && declaredMimeType.toLowerCase() !== optimized.source.mimeType) {
      throw showcaseError('MEDIA_MIME_MISMATCH', HttpStatus.BAD_REQUEST, 'MIME mismatch');
    }

    const [item] = await this.database.sql<{ id: string; status: string }[]>`
      select id, status from showcase_items
      where public_id = ${publicId} and owner_user_id = ${scope.userId}
      limit 1
    `;

    if (!item) {
      throw showcaseError('SHOWCASE_ITEM_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    if (item.status === 'removed' || item.status === 'sold') {
      throw showcaseError('SHOWCASE_INVALID_STATE', HttpStatus.BAD_REQUEST);
    }

    const key = this.storage.createShowcaseImageKey(scope.userId, 'webp');

    try {
      await this.storage.putObject({
        key,
        body: optimized.webp,
        mimeType: 'image/webp',
      });

      const image = await this.database.sql.begin(async (sql) => {
        // Advisory lock on item to prevent concurrent upload limit bypass
        await sql`select pg_advisory_xact_lock(hashtext(${`showcase-images:${item.id}`}))`;

        const [countRow] = await sql<{ count: number }[]>`
          select count(*)::int as count from showcase_item_images where item_id = ${item.id}
        `;

        const count = countRow?.count ?? 0;
        if (count >= 5) {
          throw showcaseError(
            'SHOWCASE_IMAGE_LIMIT_REACHED',
            HttpStatus.CONFLICT,
            'Maximum 5 images per showcase item',
          );
        }

        const [created] = await sql<ShowcaseImageRow[]>`
          insert into showcase_item_images (item_id, image_key, sort_order)
          values (${item.id}, ${key}, ${count})
          returning id, item_id, image_key, sort_order, created_at
        `;

        if (!created) {
          throw showcaseError('SHOWCASE_IMAGE_CREATE_FAILED', HttpStatus.INTERNAL_SERVER_ERROR);
        }

        return created;
      });

      return {
        id: image.id,
        imageKey: image.image_key,
        imageUrl: `/api/v1/showcase/items/${publicId}/images/${image.id}`,
        sortOrder: image.sort_order,
        createdAt: iso(image.created_at),
      };
    } catch (error) {
      await this.storage.deleteObject(key).catch(() => {});
      throw error;
    }
  }

  async deleteImage(scope: ViewerScope, publicId: string, imageId: string): Promise<{ ok: true }> {
    await this.assertMemberAccount(scope.userId);

    const [row] = await this.database.sql<{ id: string; image_key: string; item_id: string }[]>`
      select img.id, img.image_key, img.item_id
      from showcase_item_images img
      join showcase_items si on si.id = img.item_id
      where si.public_id = ${publicId}
        and si.owner_user_id = ${scope.userId}
        and img.id = ${imageId}
      limit 1
    `;

    if (!row) {
      throw showcaseError('SHOWCASE_IMAGE_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    await this.storage.deleteObject(row.image_key).catch(() => {});

    await this.database.sql.begin(async (sql) => {
      await sql`delete from showcase_item_images where id = ${row.id}`;

      // Re-sequence remaining images
      const remaining = await sql<{ id: string }[]>`
        select id from showcase_item_images
        where item_id = ${row.item_id}
        order by sort_order asc, created_at asc
      `;

      for (let i = 0; i < remaining.length; i++) {
        const r = remaining[i];
        if (r) {
          await sql`update showcase_item_images set sort_order = ${i} where id = ${r.id}`;
        }
      }
    });

    return { ok: true };
  }

  /**
   * Görsel baytlarını döndürür. Erişim kuralları `getItemDetail` ile
   * **birebir aynı** olmalıdır: aksi hâlde görsel, detay ucunun gizlediği bir
   * ilanı (taslak/arşiv/premium süresi dolmuş/engellenmiş) sızdırır
   * (denetim BULGU-R2-02). Bu yüzden görünürlük kararı `assertImageVisible`
   * içinde tek yerde tutulur.
   */
  async getImageObject(scope: ViewerScope, publicId: string, imageId: string) {
    const [row] = await this.database.sql<
      { image_key: string; status: string; owner_user_id: string }[]
    >`
      select img.image_key, si.status, si.owner_user_id
      from showcase_item_images img
      join showcase_items si on si.id = img.item_id
      where si.public_id = ${publicId} and img.id = ${imageId}
      limit 1
    `;

    if (!row) {
      throw showcaseError('SHOWCASE_IMAGE_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    await this.assertImageVisible(scope, row);

    return this.storage.getObject(row.image_key);
  }

  /**
   * `getItemDetail`'in uyguladığı görünürlük kuralının görsel yolu için
   * ayrıştırılmış hâli: sahibi her zaman görür; başkaları yalnızca `active`
   * ilanları, premium erişimi sürmekteyse ve iki taraf arasında engel yoksa.
   */
  private async assertImageVisible(
    scope: ViewerScope,
    row: { status: string; owner_user_id: string },
  ): Promise<void> {
    if (row.status === 'removed') {
      throw showcaseError('SHOWCASE_IMAGE_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    if (row.owner_user_id === scope.userId) return;

    if (row.status !== 'active') {
      throw showcaseError('SHOWCASE_IMAGE_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    const ownerAccessState = await this.premium.getShowcaseAccessState(row.owner_user_id);
    if (ownerAccessState === 'expired') {
      throw showcaseError('SHOWCASE_IMAGE_NOT_FOUND', HttpStatus.NOT_FOUND);
    }

    const [block] = await this.database.sql<{ blocker_user_id: string }[]>`
      select blocker_user_id from user_blocks
      where (blocker_user_id = ${scope.userId} and blocked_user_id = ${row.owner_user_id})
         or (blocker_user_id = ${row.owner_user_id} and blocked_user_id = ${scope.userId})
      limit 1
    `;
    if (block) {
      throw showcaseError('SHOWCASE_IMAGE_NOT_FOUND', HttpStatus.NOT_FOUND);
    }
  }

  async archiveExpiredItems(): Promise<number> {
    const rows = await this.database.sql<{ id: string }[]>`
      update showcase_items si
      set status = 'archived', updated_at = now()
      where si.status in ('active', 'reserved')
        and not exists (
          select 1 from user_premium_subscriptions ups
          where ups.user_id = si.owner_user_id
            and ups.status in ('active', 'expired')
            and (ups.status = 'active' or ups.starts_at <= now())
            and ups.expires_at > now() - interval '7 days'
        )
      returning si.id
    `;
    return rows.length;
  }
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}
