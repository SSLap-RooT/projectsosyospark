import { Inject, Injectable } from '@nestjs/common';
import type { CityDiscoverCategory, CityDiscoverResponse } from '@sosyospark/contracts';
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
  ) {}

  async city(
    userId: string,
    category: CityDiscoverCategory,
    limit: number,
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

    const loadPeople = category === 'all' || category === 'people';
    const loadEvents = category === 'all' || category === 'events';
    const loadGroups = category === 'all' || category === 'groups';
    const loadBusinesses = category === 'all' || category === 'businesses';
    const loadCampaigns = category === 'all' || category === 'campaigns';
    const from = new Date().toISOString();

    const [people, events, groups, businesses, campaigns] = await Promise.all([
      loadPeople
        ? this.social.discover(userId, 'same_province', limit)
        : Promise.resolve({ people: [] }),
      loadEvents
        ? this.events.list(scope, limit, undefined, undefined, { from })
        : Promise.resolve({ events: [] }),
      loadGroups ? this.groups.list(scope, limit) : Promise.resolve({ groups: [] }),
      loadBusinesses
        ? this.organizations.list(scope, { limit, type: 'business' })
        : Promise.resolve({ organizations: [] }),
      loadCampaigns
        ? this.campaigns.listPublic(scope, { limit })
        : Promise.resolve({ campaigns: [] }),
    ]);

    return {
      ...empty,
      people: people.people,
      events: events.events,
      groups: groups.groups,
      businesses: businesses.organizations,
      campaigns: campaigns.campaigns,
    };
  }
}
