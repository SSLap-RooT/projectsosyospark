import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  type OnModuleDestroy,
} from '@nestjs/common';
import {
  mapSettingsSchema,
  liveMapSchema,
  mapVenueEditorSchema,
  type MapConsent,
  type MapSample,
  type MapSettings,
  type MapPlace,
  type MapFriend,
  type MapVenueInput,
  type MapEvent,
  type MapVenueEditor,
} from '@sosyospark/contracts';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import { DATABASE_CLIENT } from '../tokens.js';
import { LocationsService } from '../locations/locations.service.js';
import { DiscoveryLocationService } from '../locations/discovery-location.service.js';
import { avatarUrl } from '../auth/avatar-url.js';
import {
  advance,
  band,
  eventPoint,
  lifetime,
  qualified,
  type Pin,
  type Presence,
} from './map-presence.js';
type Person = MapSettings['friends'][number];
type Area = { province: string; district: string };
type Business = Area & {
  id: string;
  name: string;
  address: string | null;
  provinceId: string;
  districtId: string;
  pin: MapVenueEditor['pin'];
};
type Preference = Omit<MapSettings, 'friends' | 'otherDevice'> & { session: string | null };
@Injectable()
export class LiveMapService implements OnModuleDestroy {
  // Single API process. Restarts intentionally discard all live observations.
  private live = new Map<string, Presence>();
  private cleanup = setInterval(() => this.prune(), 30000).unref();
  private nextRollup = 0;
  constructor(
    @Inject(DATABASE_CLIENT) private db: DatabaseClient,
    @Inject(LocationsService) private locations: LocationsService,
    @Inject(DiscoveryLocationService) private geo: DiscoveryLocationService,
  ) {}
  onModuleDestroy() {
    clearInterval(this.cleanup);
    this.live.clear();
  }
  private prune() {
    const now = Date.now();
    for (const [id, p] of this.live) if (now - p.at >= lifetime) this.live.delete(id);
  }
  private friends(id: string) {
    return this.db.sql<Person[]>`select p.user_id id,p.username,
 concat_ws(' ',p.first_name,case when not p.hide_last_name then p.last_name end) as name,p.avatar_key avatar
 from friendships f join user_profiles p on p.user_id=case when f.user_low_id=${id} then f.user_high_id else f.user_low_id end
 join users u on u.id=p.user_id and u.status='active' and u.account_kind='member'
 where (f.user_low_id=${id} or f.user_high_id=${id}) and not exists(
 select 1 from user_blocks b where (b.blocker_user_id=${id} and b.blocked_user_id=p.user_id) or (b.blocked_user_id=${id} and b.blocker_user_id=p.user_id))
 order by p.username`;
  }
  private async preference(id: string) {
    const [r] = await this.db.sql<
      Preference[]
    >`select show_friends "showFriends",session_id as session,revision,excluded,
 case when share_until>now() then (extract(epoch from share_until)*1000)::float8 end "shareUntil",count_opt_in as count,background,
 case when available_until>now() and share_until>now() then available end available,
 case when available_until>now() and share_until>now() then (extract(epoch from least(available_until,share_until))*1000)::float8 end "availableUntil"
 from mobile_map_preferences where user_id=${id}`;
    return (
      r ?? {
        showFriends: true,
        session: null,
        revision: null,
        excluded: [],
        shareUntil: null,
        count: false,
        background: false,
        available: null,
        availableUntil: null,
      }
    );
  }
  async settings(id: string, session: string) {
    const [p, friends] = await Promise.all([this.preference(id), this.friends(id)]);
    const active = !!p.session && (!!p.shareUntil || p.count);
    return mapSettingsSchema.parse({
      ...p,
      otherDevice: active && p.session !== session,
      revision: active && p.session === session ? p.revision : null,
      friends: friends.map((f) => ({ ...f, avatar: avatarUrl(f.id, f.avatar) })),
    });
  }
  async save(id: string, session: string, v: MapConsent) {
    const active = v.share !== 'off' || v.count;
    const excluded = [...new Set(v.excluded)];
    await this.db
      .sql`insert into mobile_map_preferences(user_id,session_id,show_friends,share_until,count_opt_in,background,excluded,available,available_until)
 values(${id},${active ? session : null},${v.showFriends},case ${v.share}::text
 when 'hour' then now()+interval '1 hour' when 'today' then (date_trunc('day',now() at time zone 'Europe/Istanbul')+interval '1 day') at time zone 'Europe/Istanbul'
 when 'always' then '9999-01-01'::timestamptz end,${v.count},${active && v.background},${excluded}::uuid[],${v.available},case when ${!!v.available} then now()+interval '1 hour' end)
 on conflict(user_id) do update set session_id=excluded.session_id, revision=gen_random_uuid(),show_friends=excluded.show_friends,share_until=excluded.share_until,
 count_opt_in=excluded.count_opt_in,background=excluded.background,excluded=excluded.excluded,available=excluded.available,available_until=excluded.available_until,changed_at=now()`;
    this.live.delete(id);
    return this.settings(id, session);
  }
  async sample(id: string, session: string, s: MapSample) {
    const p = await this.preference(id);
    if (p.session !== session || p.revision !== s.revision || (!p.count && !p.shareUntil))
      return { active: false };
    const scope = await this.locations.buildViewerScope(id);
    // Query a coarse cell only. Raw GPS values stay out of SQL statements.
    const lat = Math.round(s.latitude * 100) / 100,
      lon = Math.round(s.longitude * 100) / 100;
    const pins = p.count
      ? await this.db.sql<
          Pin[]
        >`select v.profile_id id,v.confirmed_at::text version,v.latitude,v.longitude
 from mobile_map_venues v join organization_profiles op on op.id=v.profile_id join organizations o on o.id=op.organization_id
 where op.status='active' and o.status='active' and o.type='business' and op.province_id=${scope.provinceId} and op.district_id=${scope.districtId}
 and v.latitude between ${lat - 0.006} and ${lat + 0.006} and v.longitude between ${lon - 0.006} and ${lon + 0.006}`
      : [];
    const now = Date.now();
    const next = advance(this.live.get(id), s, now, !!p.shareUntil, pins);
    if (next) this.live.set(id, next);
    else this.live.delete(id);
    if (now >= this.nextRollup && p.count) {
      this.nextRollup = now + 60000;
      const totals = await this.counts(now);
      await this.db.sql`delete from mobile_map_hours where bucket<now()-interval '28 days'`;
      for (const [key, n] of totals) {
        const value = band(n);
        if (!value) continue;
        const [profile, version] = key.split('|');
        if (profile && version)
          await this.db.sql`insert into mobile_map_hours(profile_id,bucket,band)
 select profile_id,date_trunc('hour',now()),${value} from mobile_map_venues where profile_id=${profile} and confirmed_at::text=${version}
 on conflict(profile_id,bucket) do update set band=greatest(mobile_map_hours.band,excluded.band)`;
      }
    }
    return { active: true };
  }
  private async counts(now: number) {
    this.prune();
    const totals = new Map<string, number>();
    const ids = [...this.live.keys()].filter((id) => this.live.get(id)?.visit);
    if (!ids.length) return totals;
    const rows = await this.db.sql<
      { id: string; revision: string }[]
    >`select p.user_id id,p.revision from mobile_map_preferences p
 join users u on u.id=p.user_id and u.status='active'
 join sessions s on s.id=p.session_id and s.user_id=p.user_id and s.revoked_at is null and least(s.expires_at,s.absolute_expires_at)>now()
 where p.user_id=any(${ids}::uuid[]) and p.count_opt_in`;
    for (const row of rows) {
      const current = this.live.get(row.id);
      const visit = current?.revision === row.revision && qualified(current, now);
      if (visit) {
        const key = visit.id + '|' + visit.version;
        totals.set(key, (totals.get(key) ?? 0) + 1);
      }
    }
    return totals;
  }
  private async shared(id: string, now: number) {
    const friends = await this.friends(id);
    const ids = friends.filter((f) => this.live.get(f.id)?.point).map((f) => f.id);
    if (!ids.length) return [];
    const rows = await this.db.sql<
      {
        id: string;
        revision: string;
        expires: number;
        available: MapFriend['available'];
        availableUntil: number | null;
      }[]
    >`
 select p.user_id id,p.revision,(extract(epoch from least(p.share_until,s.expires_at,s.absolute_expires_at))*1000)::float8 expires,
 case when p.available_until>now() then p.available end available,(extract(epoch from p.available_until)*1000)::float8 "availableUntil"
 from mobile_map_preferences p join sessions s on s.id=p.session_id and s.user_id=p.user_id and s.revoked_at is null and least(s.expires_at,s.absolute_expires_at)>now()
 where p.user_id=any(${ids}::uuid[]) and p.share_until>now() and not (${id}::uuid=any(p.excluded))`;
    const byId = new Map(friends.map((f) => [f.id, f]));
    return rows.flatMap((r) => {
      const f = byId.get(r.id),
        p = this.live.get(r.id);
      return f && p?.point && p.revision === r.revision && now - p.at < lifetime
        ? [
            {
              ...f,
              avatar: avatarUrl(f.id, f.avatar),
              at: p.at,
              point: p.point,
              expires: Math.min(r.expires, p.at + lifetime),
              available: r.available,
              availableUntil: r.availableUntil,
            },
          ]
        : [];
    });
  }
  async read(id: string) {
    const scope = await this.locations.buildViewerScope(id);
    const { showFriends } = await this.preference(id);
    const at = Date.now();
    const [[area], places, events, totals, friends] = await Promise.all([
      this.db.sql<
        Area[]
      >`select p.name province,d.name district from districts d join provinces p on p.id=d.province_id where d.id=${scope.districtId}`,
      this.db.sql<
        (MapPlace & { id: string; version: string })[]
      >`select op.id,v.confirmed_at::text version,op.public_id profile,op.display_name as name,op.slug,op.address_text address,d.name district,v.latitude,v.longitude,v.category,op.opening_hours "openingHours",
 exists(select 1 from saved_items where user_id=${id} and entity_type='organization' and entity_public_id=op.public_id) saved,
 coalesce((select json_agg(json_build_object('id',c.public_id,'title',c.title,'benefit',c.benefit_text) order by c.ends_at) from promo_campaigns c
 where c.organization_profile_id=op.id and c.status='active' and c.starts_at<=now() and c.ends_at>now() and c.province_id=${scope.provinceId} and (c.district_id is null or c.district_id=${scope.districtId})),'[]') campaigns,
 array(select extract(hour from bucket at time zone 'Europe/Istanbul')::int h from mobile_map_hours where profile_id=op.id and bucket>=now()-interval '28 days' group by 1 having count(*)>=3 order by avg(band) desc,count(*) desc,h limit 3) hours
 from mobile_map_venues v join organization_profiles op on op.id=v.profile_id join organizations o on o.id=op.organization_id join districts d on d.id=op.district_id
 where op.status='active' and o.status='active' and o.type='business' and op.province_id=${scope.provinceId} and op.district_id=${scope.districtId} order by op.display_name`,
      this.db.sql<
        (MapEvent & { url: string | null })[]
      >`select e.slug,e.title,coalesce(viewer_matches_event_interests(${id},e.id),false) recommended,e.event_type='instant' instant,e.maps_url url,e.venue_name place,op.public_id profile,
 (extract(epoch from e.starts_at)*1000)::float8 start,(extract(epoch from e.registration_deadline)*1000)::float8 until,greatest(0,e.capacity-e.confirmed_count) "left"
 from events e left join event_host_assignments a on a.event_id=e.id and a.status='active'
 left join organization_profiles op on op.id=a.organization_profile_id and op.status='active' and op.district_id=${scope.districtId}
 where e.status='published' and e.organizer_group_id is null and e.province_id=${scope.provinceId} and (e.scope='province' or e.district_id=${scope.districtId})
 and e.ends_at>now() and e.starts_at<((date_trunc('day',now() at time zone 'Europe/Istanbul')+interval '1 day') at time zone 'Europe/Istanbul')
 and not exists(select 1 from user_blocks where (blocker_user_id=${id} and blocked_user_id=e.organizer_user_id) or (blocked_user_id=${id} and blocker_user_id=e.organizer_user_id))
 order by recommended desc, e.starts_at`,
      this.counts(at),
      showFriends ? this.shared(id, at) : [],
    ]);
    const byId = new Map(places.map((p) => [p.profile, p]));
    return liveMapSchema.parse({
      at,
      showFriends,
      center: area ? this.geo.center(area.province, area.district) : null,
      friends,
      places: places.map((p) => ({ ...p, band: band(totals.get(p.id + '|' + p.version) ?? 0) })),
      events: events.map((e) => {
        const venue = e.profile ? byId.get(e.profile) : null;
        return { ...e, profile: venue?.profile ?? null, point: venue ?? eventPoint(e.url) };
      }),
    });
  }
  private async managed(sql: TransactionSql, id: string, profile: string) {
    const [row] = await sql<
      Business[]
    >`select op.id,op.display_name name,op.address_text address,op.province_id "provinceId",op.district_id "districtId",p.name province,d.name district,
 case when v.profile_id is not null then json_build_object('longitude',v.longitude,'latitude',v.latitude,'category',v.category) end pin
 from organization_profiles op join organizations o on o.id=op.organization_id join provinces p on p.id=op.province_id join districts d on d.id=op.district_id
 join organization_memberships om on om.organization_id=o.id and (om.profile_id is null or om.profile_id=op.id)
 left join mobile_map_venues v on v.profile_id=op.id
 where op.public_id=${profile} and o.status='active' and op.status='active' and o.type='business'
 and om.user_id=${id} and om.status='active' and om.role in ('owner','admin') for update of op,om,o`;
    if (!row) throw new ForbiddenException();
    return row;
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
    const point = 'remove' in v ? null : await this.geo.resolve(v.latitude, v.longitude);
    await this.db.sql.begin(async (tx) => {
      const r = await this.managed(tx, id, v.profile);
      if (
        !('remove' in v) &&
        (point?.province?.id !== r.provinceId || point.district?.id !== r.districtId)
      )
        throw new BadRequestException({ code: 'MAP_DISTRICT' });
      if (
        !('remove' in v) &&
        r.pin &&
        v.latitude === r.pin.latitude &&
        v.longitude === r.pin.longitude
      ) {
        await tx`update mobile_map_venues set category=${v.category} where profile_id=${r.id}`;
        return;
      }
      await tx`delete from mobile_map_venues where profile_id=${r.id}`;
      if (!('remove' in v))
        await tx`insert into mobile_map_venues(profile_id,latitude,longitude,category) values(${r.id},${v.latitude},${v.longitude},${v.category})`;
    });
    return { ok: true };
  }
}
