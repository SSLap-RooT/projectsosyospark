import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import {
  AdminLocationChangeRequestsController,
  LocationsController,
  ProfileLocationController,
} from './locations.controller.js';
import { LocationPolicyService } from './location-policy.service.js';
import { LocationsRepository } from './locations.repository.js';
import { LocationsService } from './locations.service.js';
import { DiscoveryLocationService } from './discovery-location.service.js';

@Module({
  imports: [AuthModule],
  controllers: [
    LocationsController,
    ProfileLocationController,
    AdminLocationChangeRequestsController,
  ],
  providers: [
    LocationsRepository,
    LocationsService,
    LocationPolicyService,
    DiscoveryLocationService,
  ],
  exports: [LocationsService, LocationPolicyService, DiscoveryLocationService],
})
export class LocationsModule {}
