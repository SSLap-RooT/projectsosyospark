import { BUSINESS_IMAGE_MAX_BYTES } from '@sosyospark/contracts';
import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type {
  CreateGroupPostRequest,
  CreateOrganizationMenuCategoryRequest,
  CreateOrganizationMenuItemRequest,
  FeedResponse,
  OpeningHours,
  PublicBusinessCatalog,
  OrganizationAmenity,
  OrganizationGalleryImage,
  OrganizationMenuCategory,
  UpdateOrganizationMenuCategoryRequest,
  UpdateOrganizationMenuItemRequest,
  BusinessFacilities,
  UpdateBusinessFacilitiesRequest,
  UpdateOrganizationPostRequest,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { createOptimizedPlatformImage } from '../posts/image-derivatives.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { PostsService } from '../posts/posts.service.js';
import { DATABASE_CLIENT } from '../tokens.js';
import { canManageOrganization } from './organization-policy.js';
import { OrganizationsService } from './organizations.service.js';
import { OrganizationsRepository } from './organizations.repository.js';
import { createMenuItemImage } from './menu-item-image.js';

const IMAGE_MAX_BYTES = BUSINESS_IMAGE_MAX_BYTES;

@Injectable()
export class BusinessProfileService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(OrganizationsService) private readonly organizations: OrganizationsService,
    @Inject(PostsService) private readonly posts: PostsService,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
    @Inject(OrganizationsRepository) private readonly repository: OrganizationsRepository,
    @Inject(ModerationService) private readonly moderation: ModerationService,
  ) {}

  async publicPosts(
    scope: ViewerScope,
    slug: string,
    limit: number,
    cursor?: string,
  ): Promise<FeedResponse> {
    const profile = await this.requirePublicProfile(scope, slug);
    return this.posts.getOrganizationFeed(scope, profile.organization_id, limit, cursor);
  }

  async managePosts(scope: ViewerScope, publicId: string, limit: number, cursor?: string) {
    const manage = await this.requireManager(publicId, scope.userId);
    return this.posts.getManagedOrganizationFeed(
      scope,
      manage.organizationId,
      publicId,
      limit,
      cursor,
    );
  }

  async managedPostMedia(publicId: string, userId: string, postPublicId: string, mediaId: string) {
    const manage = await this.requireManager(publicId, userId);
    return this.posts.getManagedOrganizationMedia(
      userId,
      manage.organizationId,
      postPublicId,
      mediaId,
    );
  }

  async createPost(scope: ViewerScope, publicId: string, input: CreateGroupPostRequest) {
    const manage = await this.requireMutableManager(publicId, scope.userId);
    return this.posts.createOrganizationPost(
      scope,
      manage.organizationId,
      publicId,
      {
        provinceId: manage.manage.profiles[0]!.province.id,
        districtId: manage.manage.profiles[0]!.district.id,
      },
      input,
    );
  }

  async uploadPostMedia(
    publicId: string,
    userId: string,
    body: Buffer,
    contentType: string | undefined,
  ) {
    await this.requireMutableManager(publicId, userId);
    return this.posts.uploadMedia(userId, body, contentType);
  }

  async updatePost(
    scope: ViewerScope,
    publicId: string,
    postPublicId: string,
    input: UpdateOrganizationPostRequest,
  ) {
    const manage = await this.requireMutableManager(publicId, scope.userId);
    return this.posts.updateOrganizationPost(
      scope,
      manage.organizationId,
      publicId,
      postPublicId,
      input,
    );
  }

  async deletePost(publicId: string, userId: string, postPublicId: string) {
    const manage = await this.requireMutableManager(publicId, userId);
    const rows = await this.database.sql<{ id: string }[]>`
      update posts
      set status = 'deleted', deleted_at = now(), updated_at = now()
      where public_id = ${postPublicId}
        and organization_id = ${manage.organizationId}
        and status <> 'deleted'
      returning id
    `;
    if (!rows[0]) throw businessError('POST_NOT_FOUND', HttpStatus.NOT_FOUND);
  }

  async publicMenu(scope: ViewerScope, slug: string): Promise<OrganizationMenuCategory[]> {
    const profile = await this.requirePublicProfile(scope, slug);
    return this.listMenu(profile.id, false);
  }

  async anonymousCatalog(slug: string): Promise<PublicBusinessCatalog> {
    const profileId = await this.requireAnonymousBusiness(slug);
    const [menu, gallery, campaigns] = await Promise.all([
      this.listMenu(profileId, false),
      this.listGallery(profileId, slug),
      this.database.sql<
        { public_id: string; title: string; benefit_text: string; ends_at: Date }[]
      >`
        select pc.public_id, pc.title, pc.benefit_text, pc.ends_at
        from promo_campaigns pc
        join organization_profiles op
          on op.id = pc.organization_profile_id and op.organization_id = pc.organization_id
        where op.id = ${profileId} and pc.status = 'active'
          and pc.starts_at <= now() and pc.ends_at > now()
        order by pc.ends_at, pc.public_id
      `,
    ]);
    const mediaBase = `/api/v1/public/organizations/${encodeURIComponent(slug)}/catalog`;
    return {
      menu: menu.map((category) => ({
        ...category,
        items: category.items.map((item) => ({
          ...item,
          imageUrl: item.imageUrl ? `${mediaBase}/menu/${item.publicId}` : null,
        })),
      })),
      gallery: gallery.map((image) => ({
        ...image,
        imageUrl: `${mediaBase}/gallery/${image.publicId}`,
      })),
      campaigns: campaigns.map((campaign) => ({
        publicId: campaign.public_id,
        title: campaign.title,
        benefitText: campaign.benefit_text,
        endsAt: new Date(campaign.ends_at).toISOString(),
      })),
    };
  }

  async anonymousCatalogImage(slug: string, publicId: string, kind: 'menu' | 'gallery') {
    const profileId = await this.requireAnonymousBusiness(slug);
    const [image] =
      kind === 'menu'
        ? await this.database.sql<{ storage_key: string | null }[]>`
            select i.image_key as storage_key
            from organization_menu_items i
            join organization_menu_categories c on c.id = i.category_id
            where c.organization_profile_id = ${profileId}
              and c.active and i.active and i.public_id = ${publicId}
          `
        : await this.database.sql<{ storage_key: string }[]>`
            select storage_key from organization_gallery_images
            where organization_profile_id = ${profileId} and public_id = ${publicId}
          `;
    if (!image?.storage_key)
      throw businessError('ORGANIZATION_IMAGE_NOT_FOUND', HttpStatus.NOT_FOUND);
    return this.storage.getObject(image.storage_key);
  }

  private async requireAnonymousBusiness(slug: string) {
    const [profile] = await this.database.sql<{ id: string }[]>`
      select op.id from organization_profiles op
      join organizations o on o.id = op.organization_id
      where op.id = (select profile_id from organization_profile_addresses where slug = ${slug}) and op.status = 'active' and o.status = 'active'
        and o.type = 'business'
    `;
    if (!profile) throw businessError('ORGANIZATION_NOT_FOUND', HttpStatus.NOT_FOUND);
    return profile.id;
  }

  async manageMenu(publicId: string, userId: string): Promise<OrganizationMenuCategory[]> {
    const manage = await this.requireManager(publicId, userId);
    return this.listMenu(manage.profileId, true);
  }

  async createMenuCategory(
    publicId: string,
    userId: string,
    input: CreateOrganizationMenuCategoryRequest,
  ) {
    const manage = await this.requireMutableManager(publicId, userId);
    const now = new Date().toISOString();
    const maxPos =
      (
        await this.database.sql<{ n: number }[]>`
        select coalesce(max(position), -1)::int as n
        from organization_menu_categories
        where organization_profile_id = ${manage.profileId}
      `
      )[0]?.n ?? -1;
    await this.database.sql`
      insert into organization_menu_categories (
        organization_profile_id, name, position, active, created_at, updated_at
      )
      values (
        ${manage.profileId}, ${input.name}, ${input.position ?? maxPos + 1}, ${input.active ?? true},
        ${now}, ${now}
      )
    `;
    return this.listMenu(manage.profileId, true);
  }

  async updateMenuCategory(
    publicId: string,
    userId: string,
    categoryPublicId: string,
    input: UpdateOrganizationMenuCategoryRequest,
  ) {
    const manage = await this.requireMutableManager(publicId, userId);
    const now = new Date().toISOString();
    await this.database.sql.begin(async (sql) => {
      await sql`select id from organization_profiles where id = ${manage.profileId} for update`;
      const categories = await sql<{ id: string; public_id: string }[]>`
        select id, public_id from organization_menu_categories
        where organization_profile_id = ${manage.profileId}
        order by position, created_at, public_id for update
      `;
      const target = categories.find((category) => category.public_id === categoryPublicId);
      if (!target) throw businessError('MENU_CATEGORY_NOT_FOUND', HttpStatus.NOT_FOUND);
      await sql`
        update organization_menu_categories
        set name = coalesce(${input.name ?? null}, name),
          active = coalesce(${input.active ?? null}, active), updated_at = ${now}
        where id = ${target.id}
      `;
      if (input.position !== undefined) {
        const ordered = categories.filter((category) => category.id !== target.id);
        ordered.splice(Math.min(input.position, ordered.length), 0, target);
        await sql`
          update organization_menu_categories c set position = ordering.ordinality - 1, updated_at = ${now}
          from unnest(${ordered.map((category) => category.id)}::uuid[]) with ordinality as ordering(id, ordinality)
          where c.id = ordering.id
        `;
      }
    });
    return this.listMenu(manage.profileId, true);
  }

  async createMenuItem(
    publicId: string,
    userId: string,
    categoryPublicId: string,
    input: CreateOrganizationMenuItemRequest,
  ) {
    const manage = await this.requireMutableManager(publicId, userId);
    const category = await this.database.sql<{ id: string }[]>`
      select id from organization_menu_categories
      where public_id = ${categoryPublicId} and organization_profile_id = ${manage.profileId}
      limit 1
    `;
    if (!category[0]) throw businessError('MENU_CATEGORY_NOT_FOUND', HttpStatus.NOT_FOUND);
    const now = new Date().toISOString();
    const inserted = await this.database.sql<{ public_id: string }[]>`
      insert into organization_menu_items (
        category_id, name, description, price_kurus, position, active, created_at, updated_at
      )
      values (
        ${category[0].id}, ${input.name}, ${input.description ?? null}, ${input.priceKurus},
        ${input.position ?? 0}, ${input.active ?? true}, ${now}, ${now}
      )
      returning public_id
    `;
    if (!inserted[0]) throw businessError('MENU_ITEM_NOT_FOUND', HttpStatus.NOT_FOUND);
    return {
      categories: await this.listMenu(manage.profileId, true),
      itemPublicId: inserted[0].public_id,
    };
  }

  async updateMenuItem(
    publicId: string,
    userId: string,
    itemPublicId: string,
    input: UpdateOrganizationMenuItemRequest,
  ) {
    const manage = await this.requireMutableManager(publicId, userId);
    const now = new Date().toISOString();
    const rows = await this.database.sql<{ id: string }[]>`
      update organization_menu_items i
      set name = coalesce(${input.name ?? null}, i.name),
        description = coalesce(${input.description ?? null}, i.description),
        price_kurus = coalesce(${input.priceKurus ?? null}, i.price_kurus),
        position = coalesce(${input.position ?? null}, i.position),
        active = coalesce(${input.active ?? null}, i.active),
        updated_at = ${now}
      from organization_menu_categories c
      where i.public_id = ${itemPublicId}
        and i.category_id = c.id
        and c.organization_profile_id = ${manage.profileId}
      returning i.id
    `;
    if (!rows[0]) throw businessError('MENU_ITEM_NOT_FOUND', HttpStatus.NOT_FOUND);
    return this.listMenu(manage.profileId, true);
  }

  async publicAmenities(scope: ViewerScope, slug: string): Promise<OrganizationAmenity[]> {
    const profile = await this.requirePublicProfile(scope, slug);
    return this.listAmenities(profile.id, false);
  }

  async uploadMenuItemImage(
    publicId: string,
    userId: string,
    itemPublicId: string,
    body: Buffer,
    contentType: string | undefined,
  ) {
    const manage = await this.requireMutableManager(publicId, userId);
    const [item] = await this.database.sql<{ id: string }[]>`
      select i.id from organization_menu_items i
      join organization_menu_categories c on c.id = i.category_id
      where i.public_id = ${itemPublicId} and c.organization_profile_id = ${manage.profileId}
    `;
    if (!item) throw businessError('MENU_ITEM_NOT_FOUND', HttpStatus.NOT_FOUND);
    let webp: Buffer;
    try {
      webp = await createMenuItemImage(body, contentType);
    } catch (error) {
      const code = error instanceof Error ? error.message : 'ORGANIZATION_IMAGE_INVALID';
      throw businessError(
        code,
        code === 'ORGANIZATION_IMAGE_TOO_LARGE'
          ? HttpStatus.PAYLOAD_TOO_LARGE
          : HttpStatus.BAD_REQUEST,
      );
    }
    const key = this.storage.createOrganizationMenuItemKey(publicId, 'webp');
    let previous: string | null = null;
    try {
      await this.storage.putObject({ key, body: webp, mimeType: 'image/webp' });
      await this.database.sql.begin(async (sql) => {
        const [locked] = await sql<{ image_key: string | null }[]>`
          select image_key from organization_menu_items where id = ${item.id} for update
        `;
        if (!locked) throw businessError('MENU_ITEM_NOT_FOUND', HttpStatus.NOT_FOUND);
        previous = locked.image_key;
        await sql`update organization_menu_items set image_key = ${key}, updated_at = now() where id = ${item.id}`;
      });
    } catch (error) {
      await this.storage.deleteObject(key).catch(() => undefined);
      throw error;
    }
    if (previous) await this.storage.deleteObject(previous).catch(() => undefined);
    return this.listMenu(manage.profileId, true);
  }

  async menuItemImageContent(scope: ViewerScope, slugOrId: string, itemPublicId: string) {
    const [row] = await this.database.sql<
      {
        image_key: string | null;
        organization_public_id: string;
        profile_slug: string;
        visible: boolean;
      }[]
    >`
      select i.image_key, o.public_id as organization_public_id, op.slug as profile_slug,
        (o.status = 'active' and op.status = 'active' and c.active and i.active) as visible
      from organization_menu_items i
      join organization_menu_categories c on c.id = i.category_id
      join organization_profiles op on op.id = c.organization_profile_id
      join organizations o on o.id = op.organization_id
      where i.public_id = ${itemPublicId}
        and (op.id = (select profile_id from organization_profile_addresses where slug = ${slugOrId}) or o.public_id::text = ${slugOrId})
    `;
    if (!row?.image_key) throw businessError('MENU_ITEM_NOT_FOUND', HttpStatus.NOT_FOUND);
    if (row.visible) await this.requirePublicProfile(scope, row.profile_slug);
    else await this.requireManager(row.organization_public_id, scope.userId);
    return this.storage.getObject(row.image_key);
  }

  async managedMenuItemImageContent(publicId: string, userId: string, itemPublicId: string) {
    const manage = await this.requireManager(publicId, userId);
    const [item] = await this.database.sql<{ image_key: string | null }[]>`
      select i.image_key from organization_menu_items i
      join organization_menu_categories c on c.id = i.category_id
      where i.public_id = ${itemPublicId} and c.organization_profile_id = ${manage.profileId}
    `;
    if (!item?.image_key) throw businessError('MENU_ITEM_NOT_FOUND', HttpStatus.NOT_FOUND);
    return this.storage.getObject(item.image_key);
  }

  async manageAmenities(publicId: string, userId: string): Promise<OrganizationAmenity[]> {
    const manage = await this.requireManager(publicId, userId);
    return this.listAmenities(manage.profileId, true);
  }

  async updateAmenities(publicId: string, userId: string, slugs: string[]) {
    const manage = await this.requireMutableManager(publicId, userId);
    const now = new Date().toISOString();
    const defs = await this.database.sql<{ id: string; slug: string }[]>`
      select id, slug from organization_amenities
      where active = true and slug = any(${slugs}::text[])
    `;
    await this.database.sql.begin(async (sql) => {
      await sql`
        delete from organization_profile_amenities
        where organization_profile_id = ${manage.profileId}
      `;
      for (const def of defs) {
        await sql`
          insert into organization_profile_amenities (
            organization_profile_id, amenity_id, declared_at, updated_at
          )
          values (${manage.profileId}, ${def.id}, ${now}, ${now})
        `;
      }
    });
    return this.listAmenities(manage.profileId, true);
  }

  async publicFacilities(scope: ViewerScope, slug: string): Promise<BusinessFacilities> {
    const profile = await this.requirePublicBusinessProfile(scope, slug);
    return this.readFacilities(profile.id);
  }

  async manageFacilities(publicId: string, userId: string): Promise<BusinessFacilities> {
    const manage = await this.requireBusinessManager(publicId, userId);
    return this.readFacilities(manage.profileId);
  }

  async updateFacilities(
    publicId: string,
    userId: string,
    input: UpdateBusinessFacilitiesRequest,
  ): Promise<BusinessFacilities> {
    const manage = await this.requireMutableBusinessManager(publicId, userId);
    const now = new Date().toISOString();
    await this.database.sql`
      update organization_profiles
      set max_capacity = ${input.maxCapacity},
        has_internet = ${input.hasInternet},
        service_type = ${input.serviceType}::business_service_type,
        smoking_allowed = ${input.smokingAllowed},
        has_kids_area = ${input.hasKidsArea},
        has_alcohol_service = ${input.hasAlcoholService},
        has_air_conditioning = ${input.hasAirConditioning},
        has_music = ${input.hasMusic},
        custom_facilities = ${JSON.stringify(input.customFacilities)}::jsonb,
        facilities_updated_at = ${now},
        updated_at = ${now}
      where id = ${manage.profileId}
    `;
    return this.readFacilities(manage.profileId);
  }

  async updateOpeningHours(publicId: string, userId: string, openingHours: OpeningHours | null) {
    const manage = await this.requireMutableManager(publicId, userId);
    const now = new Date().toISOString();
    await this.database.sql`
      update organization_profiles
      set opening_hours = ${openingHours ? JSON.stringify(openingHours) : null}::jsonb,
        updated_at = ${now}
      where id = ${manage.profileId}
    `;
    return this.organizations.manage(publicId, userId);
  }

  async publicGallery(scope: ViewerScope, slug: string): Promise<OrganizationGalleryImage[]> {
    const profile = await this.requirePublicProfile(scope, slug);
    return this.listGallery(profile.id, slug);
  }

  async manageGallery(
    publicId: string,
    userId: string,
    profilePublicId?: string,
  ): Promise<OrganizationGalleryImage[]> {
    const manage = await this.requireManager(publicId, userId, profilePublicId);
    return this.listGallery(manage.profileId, publicId, true, profilePublicId);
  }

  async uploadGalleryImage(
    publicId: string,
    userId: string,
    body: Buffer,
    contentType: string | undefined,
    profilePublicId?: string,
  ) {
    const manage = await this.requireMutableManager(publicId, userId, false, profilePublicId);
    const key = await this.putImage(publicId, body, contentType, 'gallery');
    const now = new Date().toISOString();
    await this.database.sql`
      insert into organization_gallery_images (
        organization_profile_id, storage_key, position, created_by_user_id, created_at, updated_at
      )
      values (${manage.profileId}, ${key}, 0, ${userId}, ${now}, ${now})
    `;
    return this.listGallery(manage.profileId, publicId, true, profilePublicId);
  }

  async deleteGalleryImage(
    publicId: string,
    userId: string,
    imagePublicId: string,
    profilePublicId?: string,
  ) {
    const manage = await this.requireMutableManager(publicId, userId, false, profilePublicId);
    const rows = await this.database.sql<{ storage_key: string }[]>`
      delete from organization_gallery_images
      where public_id = ${imagePublicId} and organization_profile_id = ${manage.profileId}
      returning storage_key
    `;
    if (!rows[0]) throw businessError('GALLERY_IMAGE_NOT_FOUND', HttpStatus.NOT_FOUND);
    await this.storage.deleteObject(rows[0].storage_key).catch(() => undefined);
    return this.listGallery(manage.profileId, publicId, true, profilePublicId);
  }

  async galleryImageContent(scope: ViewerScope, slug: string, imagePublicId: string) {
    const profile = await this.requirePublicProfile(scope, slug);
    const rows = await this.database.sql<{ storage_key: string }[]>`
      select storage_key from organization_gallery_images
      where public_id = ${imagePublicId} and organization_profile_id = ${profile.id}
      limit 1
    `;
    if (!rows[0]) throw businessError('GALLERY_IMAGE_NOT_FOUND', HttpStatus.NOT_FOUND);
    return this.storage.getObject(rows[0].storage_key);
  }

  async managedGalleryImageContent(
    publicId: string,
    userId: string,
    imagePublicId: string,
    profilePublicId?: string,
  ) {
    const manage = await this.requireManager(publicId, userId, profilePublicId);
    const [image] = await this.database.sql<{ storage_key: string }[]>`
      select storage_key from organization_gallery_images
      where public_id = ${imagePublicId} and organization_profile_id = ${manage.profileId}
      limit 1
    `;
    if (!image) throw businessError('GALLERY_IMAGE_NOT_FOUND', HttpStatus.NOT_FOUND);
    return this.storage.getObject(image.storage_key);
  }

  async managedCover(publicId: string, userId: string, profilePublicId: string) {
    const manage = await this.requireManager(publicId, userId, profilePublicId);
    const [profile] = await this.database.sql<{ cover_key: string | null }[]>`
      select cover_key from organization_profiles
      where public_id = ${profilePublicId} and organization_id = ${manage.organizationId}
      limit 1
    `;
    if (!profile?.cover_key)
      throw businessError('ORGANIZATION_COVER_NOT_FOUND', HttpStatus.NOT_FOUND);
    return this.storage.getObject(profile.cover_key);
  }

  async publicLogo(scope: ViewerScope, slug: string) {
    const profile = await this.requirePublicProfile(scope, slug);
    if (!profile.logo_key) throw businessError('ORGANIZATION_LOGO_NOT_FOUND', HttpStatus.NOT_FOUND);
    return this.storage.getObject(profile.logo_key);
  }

  async publicCover(scope: ViewerScope, slug: string) {
    const profile = await this.requirePublicProfile(scope, slug);
    if (!profile.cover_key)
      throw businessError('ORGANIZATION_COVER_NOT_FOUND', HttpStatus.NOT_FOUND);
    return this.storage.getObject(profile.cover_key);
  }

  async uploadCover(
    publicId: string,
    userId: string,
    body: Buffer,
    contentType: string | undefined,
    profilePublicId?: string,
  ) {
    const manage = await this.requireMutableManager(publicId, userId, false, profilePublicId);
    const key = await this.putImage(publicId, body, contentType, 'cover');
    const previous = (
      await this.database.sql<{ cover_key: string | null }[]>`
        select cover_key from organization_profiles where id = ${manage.profileId} limit 1
      `
    )[0]?.cover_key;
    const now = new Date().toISOString();
    await this.database.sql`
      update organization_profiles
      set cover_key = ${key}, updated_at = ${now}
      where id = ${manage.profileId}
    `;
    if (previous && previous !== key) {
      await this.storage.deleteObject(previous).catch(() => undefined);
    }
    return this.organizations.manage(publicId, userId);
  }

  private async listMenu(profileId: string, includeInactive: boolean) {
    const categories = await this.database.sql<
      {
        public_id: string;
        name: string;
        position: number;
        active: boolean;
        slug: string;
        organization_public_id: string;
      }[]
    >`
      select c.public_id, c.name, c.position, c.active, op.slug,
        o.public_id as organization_public_id
      from organization_menu_categories c
      join organization_profiles op on op.id = c.organization_profile_id
      join organizations o on o.id = op.organization_id
      where c.organization_profile_id = ${profileId}
        and (${includeInactive} or c.active = true)
      order by c.position asc, c.created_at asc
    `;
    const items = await this.database.sql<
      {
        category_public_id: string;
        public_id: string;
        name: string;
        description: string | null;
        price_kurus: string;
        image_key: string | null;
        position: number;
        active: boolean;
      }[]
    >`
      select c.public_id as category_public_id, i.public_id, i.name, i.description,
        i.price_kurus::text as price_kurus, i.image_key, i.position, i.active
      from organization_menu_items i
      join organization_menu_categories c on c.id = i.category_id
      where c.organization_profile_id = ${profileId}
        and (${includeInactive} or (c.active = true and i.active = true))
      order by i.position asc, i.created_at asc
    `;
    return categories.map((category) => ({
      publicId: category.public_id,
      name: category.name,
      position: category.position,
      active: category.active,
      items: items
        .filter((item) => item.category_public_id === category.public_id)
        .map((item) => ({
          publicId: item.public_id,
          name: item.name,
          description: item.description,
          priceKurus: Number(item.price_kurus),
          imageUrl: item.image_key
            ? includeInactive
              ? `/api/v1/organizations/${category.organization_public_id}/menu-items/${item.public_id}/image/manage`
              : `/api/v1/organizations/${category.slug}/menu-items/${item.public_id}/image`
            : null,
          position: item.position,
          active: item.active,
        })),
    }));
  }

  private async listAmenities(profileId: string, includeUnselected: boolean) {
    const rows = await this.database.sql<
      { slug: string; name_key: string; selected: boolean; active: boolean; position: number }[]
    >`
      select a.slug, a.name_key, (pa.amenity_id is not null) as selected, a.active, a.position
      from organization_amenities a
      left join organization_profile_amenities pa
        on pa.amenity_id = a.id and pa.organization_profile_id = ${profileId}
      where a.active = true
      order by a.position asc, a.slug asc
    `;
    return rows
      .filter((row) => includeUnselected || row.selected)
      .map((row) => ({
        slug: row.slug,
        nameKey: row.name_key,
        selected: row.selected,
        active: row.active,
        position: row.position,
      }));
  }

  private async listGallery(
    profileId: string,
    slugOrPublicId: string,
    managed = false,
    profilePublicId?: string,
  ) {
    const rows = await this.database.sql<
      { public_id: string; alt_text: string | null; position: number }[]
    >`
      select public_id, alt_text, position
      from organization_gallery_images
      where organization_profile_id = ${profileId}
      order by position asc, created_at asc
    `;
    return rows.map((row) => ({
      publicId: row.public_id,
      imageUrl: `/api/v1/organizations/${slugOrPublicId}/gallery/${row.public_id}${managed ? '/manage' : ''}${managed && profilePublicId ? `?${new URLSearchParams({ profilePublicId })}` : ''}`,
      altText: row.alt_text,
      position: row.position,
    }));
  }

  private async putImage(
    organizationPublicId: string,
    body: Buffer,
    contentType: string | undefined,
    kind: 'cover' | 'gallery',
  ) {
    const declared = normalizeImageType(contentType);
    if (!declared)
      throw businessError('ORGANIZATION_IMAGE_UNSUPPORTED_TYPE', HttpStatus.BAD_REQUEST);
    if (body.length === 0) throw businessError('ORGANIZATION_IMAGE_EMPTY', HttpStatus.BAD_REQUEST);
    if (body.length > IMAGE_MAX_BYTES) {
      throw businessError('ORGANIZATION_IMAGE_TOO_LARGE', HttpStatus.PAYLOAD_TOO_LARGE);
    }
    let optimized: Awaited<ReturnType<typeof createOptimizedPlatformImage>>;
    try {
      optimized = await createOptimizedPlatformImage(body, {
        maxEdge: kind === 'cover' ? 1920 : 1600,
      });
    } catch {
      throw businessError('ORGANIZATION_IMAGE_INVALID', HttpStatus.BAD_REQUEST);
    }
    if (optimized.source.mimeType !== declared) {
      throw businessError('ORGANIZATION_IMAGE_CONTENT_TYPE_MISMATCH', HttpStatus.BAD_REQUEST);
    }
    const key =
      kind === 'cover'
        ? this.storage.createOrganizationImageKey(organizationPublicId, 'cover', 'webp')
        : this.storage.createOrganizationGalleryKey(organizationPublicId, 'webp');
    await this.storage.putObject({ key, body: optimized.webp, mimeType: 'image/webp' });
    return key;
  }

  private async requirePublicProfile(scope: ViewerScope, slug: string) {
    const visible = await this.repository.findPublicBySlug(scope, slug);
    if (!visible) throw businessError('ORGANIZATION_NOT_FOUND', HttpStatus.NOT_FOUND);
    const rows = await this.database.sql<
      {
        id: string;
        organization_id: string;
        organization_public_id: string;
        logo_key: string | null;
        cover_key: string | null;
      }[]
    >`
      select op.id, op.organization_id, o.public_id as organization_public_id,
        op.logo_key, op.cover_key
      from organization_profiles op
      join organizations o on o.id = op.organization_id
      where op.id = (select profile_id from organization_profile_addresses where slug = ${slug}) and op.status = 'active' and o.status = 'active'
      limit 1
    `;
    if (!rows[0]) throw businessError('ORGANIZATION_NOT_FOUND', HttpStatus.NOT_FOUND);
    return rows[0];
  }

  private async requirePublicBusinessProfile(scope: ViewerScope, slug: string) {
    const visible = await this.repository.findPublicBySlug(scope, slug);
    if (!visible || visible.type !== 'business')
      throw businessError('ORGANIZATION_NOT_FOUND', HttpStatus.NOT_FOUND);
    return this.requirePublicProfile(scope, slug);
  }

  private async requireManager(publicId: string, userId: string, profilePublicId?: string) {
    const manage = await this.organizations.manage(publicId, userId);
    const profile =
      profilePublicId !== undefined
        ? manage.profiles.find((entry) => entry.publicId === profilePublicId)
        : manage.profiles[0];
    if (!profile || !canManageOrganization(profile.viewerRole)) {
      throw businessError('ORGANIZATION_NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    const rows = await this.database.sql<{ id: string; organization_id: string; slug: string }[]>`
      select op.id, op.organization_id, op.slug
      from organization_profiles op
      join organizations o on o.id = op.organization_id
      where o.public_id = ${publicId}
        and (${profilePublicId ?? null}::uuid is null or op.public_id = ${profilePublicId ?? null})
      order by op.created_at asc
      limit 1
    `;
    if (!rows[0]) throw businessError('ORGANIZATION_NOT_FOUND', HttpStatus.NOT_FOUND);
    return {
      profileId: rows[0].id,
      organizationId: rows[0].organization_id,
      slug: rows[0].slug,
      profileStatus: profile.status,
      manage,
    };
  }

  private async requireMutableManager(
    publicId: string,
    userId: string,
    businessOnly = false,
    profilePublicId?: string,
  ) {
    await this.moderation.assertMutationAllowed(userId, 'organization_actions');
    const result = businessOnly
      ? await this.requireBusinessManager(publicId, userId)
      : await this.requireManager(publicId, userId, profilePublicId);
    if (result.manage.status !== 'active' || result.profileStatus !== 'active') {
      throw businessError('ORGANIZATION_NOT_ACTIVE', HttpStatus.FORBIDDEN);
    }
    return result;
  }

  private async requireMutableBusinessManager(publicId: string, userId: string) {
    return this.requireMutableManager(publicId, userId, true);
  }

  private async requireBusinessManager(publicId: string, userId: string) {
    const manage = await this.requireManager(publicId, userId);
    if (manage.manage.type !== 'business') {
      throw businessError('ORGANIZATION_NOT_FOUND', HttpStatus.NOT_FOUND);
    }
    return manage;
  }

  private async readFacilities(profileId: string): Promise<BusinessFacilities> {
    const rows = await this.database.sql<
      {
        max_capacity: number | null;
        has_internet: boolean;
        service_type: 'SELF_SERVICE' | 'WAITER_SERVICE' | null;
        smoking_allowed: boolean;
        has_kids_area: boolean;
        has_alcohol_service: boolean;
        has_air_conditioning: boolean;
        has_music: boolean;
        custom_facilities: string[];
        facilities_updated_at: Date | string | null;
      }[]
    >`
      select max_capacity, has_internet, service_type, smoking_allowed, has_kids_area,
        has_alcohol_service, has_air_conditioning, has_music, custom_facilities, facilities_updated_at
      from organization_profiles
      where id = ${profileId}
      limit 1
    `;
    const row = rows[0];
    if (!row) throw businessError('ORGANIZATION_NOT_FOUND', HttpStatus.NOT_FOUND);
    return {
      declared: Boolean(row.facilities_updated_at),
      maxCapacity: row.max_capacity,
      hasInternet: row.has_internet,
      serviceType: row.service_type,
      smokingAllowed: row.smoking_allowed,
      hasKidsArea: row.has_kids_area,
      hasAlcoholService: row.has_alcohol_service,
      hasAirConditioning: row.has_air_conditioning,
      hasMusic: row.has_music,
      customFacilities: row.custom_facilities,
    };
  }
}

function normalizeImageType(value: string | undefined) {
  const type = value?.toLowerCase();
  if (type === 'image/jpeg' || type === 'image/png' || type === 'image/webp') return type;
  return null;
}

function businessError(code: string, status: HttpStatus) {
  return new HttpException({ code, message: code }, status);
}
