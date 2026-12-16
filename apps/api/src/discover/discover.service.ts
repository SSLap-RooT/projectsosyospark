import type { DatabaseClient } from '@sosyospark/database';
import { DATABASE_CLIENT } from '../tokens.js';
import { planSettingsSchema, type PlanUpdate } from '@sosyospark/contracts';
import { Inject, Injectable } from '@nestjs/common';
import type { CityDiscoverCategory, CityDiscoverResponse } from '@sosyospark/contracts';
import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { RateLimitService } from '../auth/rate-limit.service.js';
import type { CityDiscoverQuery } from '@sosyospark/contracts';
import { CampaignsService } from '../campaigns/campaigns.service.js';
import { EventsService } from '../events/events.service.js';
import { GroupsService } from '../groups/groups.service.js';
import { LocationsService } from '../locations/locations.service.js';
import { OrganizationsService } from '../organizations/organizations.service.js';
import { SocialService } from '../social/social.service.js';

@Injectable()
export class DiscoverService {
  constructor(
    @Inject(LocationsService) private readonly locations: LocationsService,
    @Inject(SocialService) private readonly social: SocialService,
    @Inject(EventsService) private readonly events: EventsService,
    @Inject(GroupsService) private readonly groups: GroupsService,
    @Inject(OrganizationsService) private readonly organizations: OrganizationsService,
    @Inject(CampaignsService) private readonly campaigns: CampaignsService,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
  ) {}

  async settings(userId: string, update?: PlanUpdate) {
    const scope = await this.locations.buildViewerScope(userId);
    const sql = this.database.sql;
    if (update && 'series' in update) {
      const event = update.series ? await this.events.get(scope, update.series) : null;
      if (update.series && event?.status !== 'completed') throw new BadRequestException();
      await sql`insert into member_plan_preferences(user_id,series_event_id) values (${userId},(select id from events where public_id=${event?.publicId ?? null}::uuid))
 on conflict(user_id) do update set series_event_id=excluded.series_event_id,series_since=now()`;
    } else if (update) {
      await sql`insert into member_plan_preferences(user_id,topic,weekday,period,district_id) values(${userId},${update.topic},${update.weekday},${update.period},${update.notify ? scope.districtId : null})
 on conflict(user_id) do update set topic=excluded.topic,weekday=excluded.weekday,period=excluded.period,district_id=excluded.district_id,district_since=now()`;
    }
    const [row] =
      await sql`select p.topic,p.weekday,p.period,coalesce(p.district_id=${scope.districtId},false) as notify,e.title as series from member_plan_preferences p left join events e on e.id=p.series_event_id where p.user_id=${userId}`;
    return planSettingsSchema.parse(
      row ?? { topic: '', weekday: 0, period: 'all', notify: false, series: null },
    );
  }

  async city(
    userId: string,
    category: CityDiscoverCategory,
    limit: number,
    options: Partial<CityDiscoverQuery> = {},
  ): Promise<CityDiscoverResponse> {
    const scope = await this.locations.buildViewerScope(userId);
    const location = await this.locations.getProfileLocation(userId);
    const empty: CityDiscoverResponse = {
      provinceName: location?.provinceName ?? scope.provinceSlug,
      districtName: location?.districtName ?? scope.districtSlug,
      people: [],
      events: [],
      groups: [],
      businesses: [],
      campaigns: [],
    };

    const { cursor, q, when } = options;
    if (
      cursor &&
      (category === 'all' ||
        (['groups', 'businesses', 'campaigns'].includes(category) &&
          !z.string().uuid().safeParse(cursor).success))
    )
      throw new BadRequestException();
    if (when === 'plan') {
      const joined = await this.events.list(scope, 1, undefined, undefined, { joined: true });
      const invitation = await this.limits
        .securityStore()
        .then((s) => s.get('member:invite:' + userId))
        .catch(() => null);
      const suggestions = joined.events.length
        ? joined
        : await this.events.list(scope, 12, undefined, undefined, {
            window: 'today',
            recommended: true,
          });
      const plan = joined.events[0] ?? suggestions.events.find((e) => e.viewerCanJoin);
      let target: string | null = null;
      if (invitation && /^\/(etkinlikler|gruplar)\/[a-z0-9-]+$/.test(invitation)) {
        const slug = invitation.split('/')[2]!;
        if (invitation.startsWith('/gruplar/')) {
          const group = await this.groups.get(scope, slug).catch(() => null);
          if (group?.status === 'active' && !group.viewerMembership) target = invitation;
        } else {
          const event = await this.events.get(scope, slug).catch(() => null);
          if (event?.status === 'published' && event.viewerCanJoin) target = invitation;
        }
      }
      const [ticket] =
        plan?.viewerParticipation?.status === 'confirmed'
          ? await this.database.sql<
              { id: string }[]
            >`select t.public_id as id from event_tickets t join event_participations ep on ep.id=t.participation_id where ep.public_id=${plan.viewerParticipation.publicId} and ep.user_id=${userId} and t.revoked_at is null and t.used_at is null limit 1`
          : [];
      const [announcement] = await this.database.sql<
        { title: string; organization: string; slug: string; publishedAt: Date }[]
      >`
 select a.title, op.display_name as organization,op.slug,a.published_at as "publishedAt"
 from organization_announcements a join organizations o on o.id=a.organization_id and o.status='active' and o.type='institution'
 join organization_profiles op on op.organization_id=o.id and op.status='active' and op.province_id=${scope.provinceId}
 where a.status='published' and a.published_at<=now() and a.published_at>now()-interval '7 days'
 and (op.district_id is null or op.district_id=${scope.districtId})
 order by a.published_at desc limit 1`;
      return {
        ...empty,
        provinceSlug: scope.provinceSlug,
        announcement: announcement
          ? { ...announcement, publishedAt: new Date(announcement.publishedAt).toISOString() }
          : null,
        events: plan ? [plan] : [],
        planTicketId: ticket?.id ?? null,
        invitation: target,
      };
    }
    const loadPeople = category === 'all' || category === 'people';
    const loadEvents = category === 'all' || category === 'events';
    const loadGroups = category === 'all' || category === 'groups';
    const loadBusinesses = category === 'all' || category === 'businesses';
    const loadCampaigns = category === 'all' || category === 'campaigns';
    const page = cursor ? { cursor } : {};

    const [people, events, groups, businesses, campaigns] = await Promise.all([
      loadPeople
        ? this.social.discover(userId, 'same_province', limit, cursor)
        : Promise.resolve({ people: [] }),
      loadEvents
        ? this.events.list(scope, limit, cursor, undefined, {
            ...(q ? { q } : {}),
            ...(when ? { window: when } : {}),
          })
        : Promise.resolve({ events: [] }),
      loadGroups
        ? this.groups.list(scope, limit, cursor, undefined, undefined, q)
        : Promise.resolve({ groups: [] }),
      loadBusinesses
        ? this.organizations.list(scope, { limit, type: 'business', ...page, ...(q ? { q } : {}) })
        : Promise.resolve({ organizations: [] }),
      loadCampaigns
        ? this.campaigns.listPublic(scope, { limit, ...page })
        : Promise.resolve({ campaigns: [] }),
    ]);

    const result =
      category === 'all' ? null : { people, events, groups, businesses, campaigns }[category];
    return {
      ...empty,
      nextCursor:
        result && 'nextCursor' in result && typeof result.nextCursor === 'string'
          ? result.nextCursor
          : null,
      people: people.people,
      events: events.events,
      groups: groups.groups,
      businesses: businesses.organizations,
      campaigns: campaigns.campaigns,
    };
  }
}
