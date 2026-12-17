import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import {
  mapVenueEditorSchema,
  businessQueueSchema,
  type MapVenueInput,
  type MapVenueEditor,
} from '@sosyospark/contracts';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import { DATABASE_CLIENT } from '../tokens.js';
import { LocationsService } from '../locations/locations.service.js';
import {
  DiscoveryLocationService,
  matchesBusinessDistrict,
} from '../locations/discovery-location.service.js';
import { ModerationService } from '../moderation/moderation.service.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
type Area = { province: string; district: string };
type Business = Area & {
  id: string;
  name: string;
  address: string | null;
  provinceId: string;
  districtId: string;
  pin: MapVenueEditor['pin'];
};

@Injectable()
export class BusinessLocationService {
  constructor(
    @Inject(DATABASE_CLIENT) private db: DatabaseClient,
    @Inject(LocationsService) private locations: LocationsService,
    @Inject(DiscoveryLocationService) private geo: DiscoveryLocationService,
    @Inject(ModerationService) private moderation: ModerationService,
  ) {}
  private async managed(sql: TransactionSql, id: string, profile: string) {
    const [row] = await sql<
      Omit<Business, 'pin'>[]
    >`select op.id,op.map_icon icon,op.display_name name,op.address_text address,op.province_id "provinceId",op.district_id "districtId",p.name province,d.name district
 from organization_profiles op join organizations o on o.id=op.organization_id join provinces p on p.id=op.province_id join districts d on d.id=op.district_id
 join organization_memberships om on om.organization_id=o.id and (om.profile_id is null or om.profile_id=op.id)

 where op.public_id=${profile} and o.status='active' and op.status='active' and o.type='business'
 and om.user_id=${id} and om.status='active' and om.role in ('owner','admin') for update of op,om,o`;
    if (!row) throw new ForbiddenException();

    const [pin] = await sql<
      NonNullable<Business['pin']>[]
    >`select latitude,longitude,category from mobile_map_venues where profile_id=${row.id}`;
    const [last] = await sql<
      {
        status: 'approved' | 'rejected' | 'pending';
        proposed: Business['pin'];
        reason: string | null;
      }[]
    >`select status,reason,case when latitude is not null then json_build_object('latitude',latitude,'longitude',longitude,'category',category) end proposed from business_location_reviews where profile_id=${row.id} order by requested_at desc limit 1`;
    return {
      ...row,
      pin: pin ?? null,
      reviewed: !!last || !!pin,
      change: last && last.status !== 'approved' ? last : null,
    };
  }
  async venue(id: string, profile: string) {
    const r = await this.db.sql.begin((tx) => this.managed(tx, id, profile));
    return mapVenueEditorSchema.parse({
      ...r,
      profile,
      center: this.geo.center(r.province, r.district),
    });
  }
  async confirm(id: string, v: MapVenueInput) {
    await this.moderation.assertMutationAllowed(id, 'organization_actions');
    return this.db.sql.begin(async (tx) => {
      const r = await this.managed(tx, id, v.profile);
      if ('icon' in v) {
        await tx`update organization_profiles set map_icon=${v.icon} where id=${r.id}`;
        return { pending: false };
      }
      if (r.change?.status === 'pending') throw new ConflictException({ code: 'MAP_PENDING' });
      if ('remove' in v) {
        if (!r.pin) throw new BadRequestException({ code: 'MAP_MISSING' });
      } else {
        if (!matchesBusinessDistrict(v, r.province, r.district))
          throw new BadRequestException({ code: 'MAP_DISTRICT' });
        if (r.pin && r.pin.latitude === v.latitude && r.pin.longitude === v.longitude) {
          await tx`update mobile_map_venues set category=${v.category} where profile_id=${r.id}`;
          return { ok: true, pending: false };
        }
        if (!r.reviewed) {
          await tx`insert into mobile_map_venues(profile_id,latitude,longitude,category) values(${r.id},${v.latitude},${v.longitude},${v.category})`;
          return { ok: true, pending: false };
        }
      }
      const point = 'remove' in v ? null : v;
      await tx`insert into business_location_reviews(profile_id,requested_by,latitude,longitude,category,requested_at) values(${r.id},${id},${point?.latitude ?? null},${point?.longitude ?? null},${point?.category ?? null},clock_timestamp())`;
      return { ok: true, pending: true };
    });
  }
  private async queue(tx: TransactionSql, scope: ViewerScope, id?: string) {
    const { platformRole: role, adminProvinceId: province, adminDistrictId: district } = scope;
    if (
      role !== 'super_admin' &&
      !(role === 'province_admin' && province) &&
      !(role === 'district_admin' && province && district)
    )
      throw new ForbiddenException();
    const area =
      role === 'super_admin'
        ? tx`true`
        : role === 'province_admin'
          ? tx`op.province_id=${province}`
          : tx`op.province_id=${province} and op.district_id=${district}`;
    return tx<
      {
        id: string;
        profile: string;
        province: string;
        district: string;
        proposed: Business['pin'];
      }[]
    >`
 select r.id,op.id profile,op.display_name name,op.address_text address,p.name province,d.name district,r.requested_at::text "requestedAt",
 case when v.profile_id is not null then json_build_object('latitude',v.latitude,'longitude',v.longitude,'category',v.category) end current,
 case when r.latitude is not null then json_build_object('latitude',r.latitude,'longitude',r.longitude,'category',r.category) end proposed
 from business_location_reviews r join organization_profiles op on op.id=r.profile_id join organizations o on o.id=op.organization_id
 join districts d on d.id=op.district_id join provinces p on p.id=op.province_id left join mobile_map_venues v on v.profile_id=op.id
 where r.status='pending' and o.type='business' and op.status='active' and o.status='active' and ${area}
 and r.requested_by is distinct from ${scope.userId} and not exists(select 1 from organization_memberships m where m.organization_id=o.id and m.user_id=${scope.userId} and m.status='active')
 ${id ? tx`and r.id=${id} for update of op,o,r` : tx`order by r.requested_at limit 100`}`;
  }
  async pending(user: string) {
    const scope = await this.locations.buildViewerScope(user);
    return businessQueueSchema.parse(await this.db.sql.begin((tx) => this.queue(tx, scope)));
  }
  async review(user: string, id: string, decision: 'approved' | 'rejected', reason: string | null) {
    const scope = await this.locations.buildViewerScope(user);
    await this.db.sql.begin(async (tx) => {
      const [r] = await this.queue(tx, scope, id);
      if (!r) throw new ForbiddenException();
      if (decision === 'approved') {
        const point = r.proposed;
        if (point && !matchesBusinessDistrict(point, r.province, r.district))
          throw new BadRequestException({ code: 'MAP_DISTRICT' });
        // Clear anonymous hourly bands for the former site and restart the dwell timer.
        await tx`delete from mobile_map_venues where profile_id=${r.profile}`;
        if (point)
          await tx`insert into mobile_map_venues(profile_id,latitude,longitude,category) values(${r.profile},${point.latitude},${point.longitude},${point.category})`;
      }
      await tx`update business_location_reviews set status=${decision},reason=${reason},reviewed_by=${user},reviewed_at=now() where id=${id}`;
    });
    return { ok: true };
  }
}
