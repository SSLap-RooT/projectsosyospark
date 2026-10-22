import { HttpException, Inject, Injectable } from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import { manualAdInputSchema, type ManualAdInput } from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { auditScopeColumns } from '../common/audit-scope.js';
import { requireSuperAdmin } from '../common/require-super-admin.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { createAdBannerDerivatives } from '../posts/image-derivatives.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { API_ENV, DATABASE_CLIENT } from '../tokens.js';

function normalizeTargetProvinces(values: readonly string[] | undefined): string[] {
  const seen = new Set<string>();
  for (const raw of values ?? []) {
    const value = raw.trim().slice(0, 120);
    if (value) seen.add(value);
  }
  return [...seen].sort((a, b) => a.localeCompare(b, 'tr'));
}

@Injectable()
export class ManualAdsService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
    @Inject(API_ENV) private readonly env: ApiEnv,
  ) {}

  async list(scope: ViewerScope) {
    if (!['super_admin', 'province_admin', 'district_admin'].includes(scope.platformRole)) {
      throw new HttpException({ code: 'ADMIN_FORBIDDEN' }, 403);
    }
    const rows = await this.database.sql`
      select a.public_id as "publicId", p.public_id as "organizationProfilePublicId",
        coalesce(p.display_name, a.title) as "organizationName", a.title, a.body,
        a.target_scope as "targetScope", a.target_provinces as "targetProvinces",
        a.province_id as "provinceId", a.district_id as "districtId",
        coalesce(pr.name || coalesce(' / ' || d.name, ''), array_to_string(array(select name from provinces where a.target_provinces::jsonb ? slug order by name), ', '), '') as "regionLabel",
        a.target_url as "targetUrl", a.active, a.image_storage_key
      from manual_ads a left join organization_profiles p on p.id = a.organization_profile_id
      left join provinces pr on pr.id = a.province_id
      left join districts d on d.id = a.district_id
      where ${this.adminScopeWhere(scope)}
      order by a.updated_at desc
    `;
    return {
      ads: rows.map(({ image_storage_key, ...row }) => ({
        ...row,
        imageUrl: image_storage_key ? `/api/v1/manual-ads/${row.publicId}/image` : null,
      })),
    };
  }

  async businesses(userId: string) {
    await requireSuperAdmin(this.database, userId);
    return {
      businesses: await this.database.sql`
      select p.public_id as "publicId", p.display_name as name, pr.name || ' / ' || d.name as location
      from organization_profiles p join organizations o on o.id = p.organization_id
      join provinces pr on pr.id = p.province_id join districts d on d.id = p.district_id
      where p.status = 'active' and o.status = 'active' and o.type = 'business'
      order by p.display_name
    `,
    };
  }

  async save(userId: string, rawInput: ManualAdInput | object, publicId?: string) {
    await requireSuperAdmin(this.database, userId);
    const input = manualAdInputSchema.parse(rawInput);
    // Dışarıdan alınan reklamlar işletme seçilmeden de oluşturulabilir; bu
    // durumda tıklama hedefi olarak targetUrl kullanılır.
    const provinces = normalizeTargetProvinces(input.targetProvinces);
    return this.database.sql.begin(async (sql) => {
      let profileId: string | null = null;
      let provinceId = input.targetScope === 'custom' ? null : (input.provinceId ?? null);
      let districtId = input.targetScope === 'district' ? (input.districtId ?? null) : null;
      if (input.organizationProfilePublicId) {
        const [profile] = await sql`
          select p.id, p.province_id, p.district_id from organization_profiles p join organizations o on o.id = p.organization_id
          where p.public_id = ${input.organizationProfilePublicId} and p.status = 'active'
            and o.status = 'active' and o.type = 'business' for update of p for share of o
        `;
        if (!profile) throw new HttpException({ code: 'BUSINESS_PROFILE_NOT_ACTIVE' }, 400);
        profileId = profile.id as string;
        if (input.targetScope !== 'custom') provinceId ??= profile.province_id as string;
        if (input.targetScope === 'district') districtId ??= profile.district_id as string;
        // Serialize creation for the same advertiser; a business occupies at most one slot.
        const [duplicate] =
          await sql`select public_id from manual_ads where organization_profile_id = ${profile.id} and (${publicId ?? null}::uuid is null or public_id <> ${publicId ?? null}::uuid)`;
        if (duplicate) throw new HttpException({ code: 'AD_BUSINESS_ALREADY_EXISTS' }, 409);
      }
      if (input.targetScope !== 'custom') {
        const [region] = await sql`
          select p.id from provinces p
          where p.id = ${provinceId} and (
            ${input.targetScope} = 'province' or exists (
              select 1 from districts d where d.id = ${districtId} and d.province_id = p.id
            )
          )
        `;
        if (!region) throw new HttpException({ code: 'LOCATION_RELATION_INVALID' }, 400);
      } else {
        const [regions] = await sql`
          select count(*)::int as count from provinces where slug = any(${provinces}::text[])
        `;
        if (regions?.count !== provinces.length)
          throw new HttpException({ code: 'LOCATION_RELATION_INVALID' }, 400);
      }
      const [ad] = publicId
        ? await sql`update manual_ads set organization_profile_id = ${profileId}, title = ${input.title},
            body = ${input.body}, target_scope = ${input.targetScope},
            province_id = ${provinceId}, district_id = ${districtId},
            target_provinces = ${JSON.stringify(provinces)}::jsonb, target_url = ${input.targetUrl ?? null},
            active = ${input.active}, updated_at = now()
            where public_id = ${publicId} returning public_id`
        : await sql`insert into manual_ads(organization_profile_id, title, body, target_scope, province_id, district_id, target_provinces, target_url, active)
            values (${profileId}, ${input.title}, ${input.body}, ${input.targetScope}, ${provinceId}, ${districtId}, ${JSON.stringify(provinces)}::jsonb, ${input.targetUrl ?? null}, ${input.active}) returning public_id`;
      if (!ad) throw new HttpException({ code: 'AD_NOT_FOUND' }, 404);
      await sql`insert into admin_audit_events(actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (${userId}, 'manual_ad.save', 'manual_ad', ${ad.public_id}, ${JSON.stringify({ active: input.active, targetScope: input.targetScope })}::jsonb, ${auditScopeColumns(sql, userId)})`;
      return { publicId: ad.public_id as string };
    });
  }

  async remove(userId: string, publicId: string) {
    await requireSuperAdmin(this.database, userId);
    const keys = await this.database.sql.begin(async (sql) => {
      const [ad] = await sql`select title, active, image_storage_key, image_mobile_storage_key
        from manual_ads where public_id = ${publicId} for update`;
      if (!ad) throw new HttpException({ code: 'AD_NOT_FOUND' }, 404);
      if (ad.active) throw new HttpException({ code: 'AD_STILL_ACTIVE' }, 409);
      await sql`delete from manual_ads where public_id = ${publicId}`;
      await sql`insert into admin_audit_events(actor_user_id, action, target_type, target_public_id, metadata, province_id, district_id)
        values (${userId}, 'manual_ad.delete', 'manual_ad', ${publicId}, ${JSON.stringify({ title: ad.title })}::jsonb, ${auditScopeColumns(sql, userId)})`;
      return [ad.image_storage_key, ad.image_mobile_storage_key] as Array<string | null>;
    });
    await Promise.all(
      keys
        .filter((key): key is string => !!key)
        .map((key) => this.storage.deleteObject(key).catch(() => undefined)),
    );
    return { ok: true };
  }

  async upload(userId: string, publicId: string, body: Buffer, mime?: string) {
    await requireSuperAdmin(this.database, userId);
    if (!body.length || body.length > this.env.POST_MEDIA_MAX_BYTES)
      throw new HttpException({ code: 'AD_IMAGE_SIZE_INVALID' }, 400);
    const [ad] = await this.database
      .sql`select public_id from manual_ads where public_id = ${publicId}`;
    if (!ad) throw new HttpException({ code: 'AD_NOT_FOUND' }, 404);
    let images: Awaited<ReturnType<typeof createAdBannerDerivatives>>;
    try {
      images = await createAdBannerDerivatives(body);
    } catch {
      throw new HttpException({ code: 'AD_IMAGE_INVALID' }, 400);
    }
    if (mime?.toLowerCase() !== images.source.mimeType)
      throw new HttpException({ code: 'AD_IMAGE_MIME_MISMATCH' }, 400);
    const desktop = this.storage.createAdImageKey(publicId, 'webp', 'desktop');
    const mobile = this.storage.createAdImageKey(publicId, 'webp', 'mobile');
    let oldKeys: Array<string | null> = [];
    try {
      await this.storage.putObject({ key: desktop, body: images.desktop, mimeType: 'image/webp' });
      await this.storage.putObject({ key: mobile, body: images.mobile, mimeType: 'image/webp' });
      oldKeys = await this.database.sql.begin(async (sql) => {
        const [old] =
          await sql`select image_storage_key, image_mobile_storage_key from manual_ads where public_id = ${publicId} for update`;
        if (!old) throw new HttpException({ code: 'AD_NOT_FOUND' }, 404);
        await sql`update manual_ads set image_storage_key = ${desktop}, image_mobile_storage_key = ${mobile}, updated_at = now() where public_id = ${publicId}`;
        await sql`insert into admin_audit_events(actor_user_id, action, target_type, target_public_id, province_id, district_id)
          values (${userId}, 'manual_ad.image', 'manual_ad', ${publicId}, ${auditScopeColumns(sql, userId)})`;
        return [old!.image_storage_key, old!.image_mobile_storage_key];
      });
    } catch (error) {
      await Promise.all(
        [desktop, mobile].map((key) => this.storage.deleteObject(key).catch(() => undefined)),
      );
      throw error;
    }
    await Promise.all(
      oldKeys
        .filter((key): key is string => !!key)
        .map((key) => this.storage.deleteObject(key).catch(() => undefined)),
    );
    return { ok: true };
  }

  async image(scope: ViewerScope, publicId: string, mobile: boolean) {
    const [ad] = await this.database.sql`
      select a.image_storage_key, a.image_mobile_storage_key, a.target_scope,
        p.province_id, p.district_id, p.status as profile_status,
        o.status as organization_status, o.type as organization_type
      from manual_ads a
      left join organization_profiles p on p.id = a.organization_profile_id
      left join organizations o on o.id = p.organization_id
      where a.public_id = ${publicId} and (
        ${this.adminScopeWhere(scope)} or (
          a.active and (p.id is null or (p.status = 'active' and o.status = 'active' and o.type = 'business'))
          and (
            (a.target_scope = 'province' and a.province_id = ${scope.provinceId})
            or (a.target_scope = 'district' and a.province_id = ${scope.provinceId} and a.district_id = ${scope.districtId})
            or (a.target_scope = 'custom' and a.target_provinces::jsonb ? ${scope.provinceSlug})
          )
        )
      )
    `;
    const key = mobile
      ? (ad?.image_mobile_storage_key ?? ad?.image_storage_key)
      : ad?.image_storage_key;
    if (!key) throw new HttpException({ code: 'AD_NOT_FOUND' }, 404);
    return this.storage.getObject(key);
  }

  private adminScopeWhere(scope: ViewerScope) {
    return this.database.sql`(
      ${scope.platformRole} = 'super_admin'
      or (${scope.platformRole} = 'province_admin' and (
        a.province_id = ${scope.adminProvinceId}
        or (a.target_scope = 'custom' and exists (
          select 1 from provinces pr where pr.id = ${scope.adminProvinceId}
            and a.target_provinces::jsonb ? pr.slug
        ))
      ))
      or (${scope.platformRole} = 'district_admin' and a.target_scope = 'district'
        and a.province_id = ${scope.adminProvinceId} and a.district_id = ${scope.adminDistrictId})
    )`;
  }
}
