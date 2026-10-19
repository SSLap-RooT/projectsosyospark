import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  adminLocationChangeRequestsQuerySchema,
  adminLocationChangeRequestsResponseSchema,
  districtsResponseSchema,
  discoveryLocationResponseSchema,
  resolveDiscoveryLocationSchema,
  locationChangeRequestResponseSchema,
  locationIdSchema,
  locationSelectionRequestSchema,
  pendingLocationChangeRequestResponseSchema,
  profileLocationResponseSchema,
  provincesResponseSchema,
  rejectLocationChangeRequestSchema,
  saveLocationResponseSchema,
} from '@sosyospark/contracts';
import { DiscoveryLocationService } from './discovery-location.service.js';
import type { Response } from 'express';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { LocationsService } from './locations.service.js';

@Controller('locations')
export class LocationsController {
  constructor(
    @Inject(LocationsService) private readonly locations: LocationsService,
    @Inject(DiscoveryLocationService) private readonly discovery: DiscoveryLocationService,
  ) {}

  @Post('discovery/resolve')
  @UseGuards(OriginGuard)
  async resolveDiscovery(
    @Body(new ZodValidationPipe(resolveDiscoveryLocationSchema)) body: unknown,
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = resolveDiscoveryLocationSchema.parse(body);
    return discoveryLocationResponseSchema.parse(
      await this.discovery.resolve(input.latitude, input.longitude),
    );
  }

  @Get('provinces')
  async provinces(@Res({ passthrough: true }) res: Response) {
    setNoStore(res);
    return provincesResponseSchema.parse({
      provinces: await this.locations.listProvinces(),
    });
  }

  @Get('provinces/:provinceId/districts')
  async districts(
    @Param('provinceId') provinceId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return districtsResponseSchema.parse({
      districts: await this.locations.listDistricts(provinceId),
    });
  }
}

@Controller('profile/location')
export class ProfileLocationController {
  constructor(@Inject(LocationsService) private readonly locations: LocationsService) {}

  @Get()
  @UseGuards(SessionGuard)
  async get(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const location = await this.locations.getProfileLocation(auth.user.id);
    return profileLocationResponseSchema.parse({
      hasLocation: location != null,
      location,
    });
  }

  @Post()
  @UseGuards(OriginGuard, SessionGuard)
  async post(
    @Body(new ZodValidationPipe(locationSelectionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = locationSelectionRequestSchema.parse(body);
    const location = await this.locations.selectInitialLocation(auth.user.id, input);
    return saveLocationResponseSchema.parse({ ok: true, location });
  }

  @Get('change-request')
  @UseGuards(SessionGuard)
  async pendingChangeRequest(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return pendingLocationChangeRequestResponseSchema.parse({
      request: await this.locations.getPendingLocationChangeRequest(auth.user.id),
    });
  }

  @Patch()
  @UseGuards(OriginGuard, SessionGuard)
  async patch(
    @Body(new ZodValidationPipe(locationSelectionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = locationSelectionRequestSchema.parse(body);
    return locationChangeRequestResponseSchema.parse({
      request: await this.locations.requestLocationChange(auth.user.id, input),
    });
  }

  @Post('change-request/cancel')
  @UseGuards(OriginGuard, SessionGuard)
  async cancelChangeRequest(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return locationChangeRequestResponseSchema.parse({
      request: await this.locations.cancelPendingLocationChangeRequest(auth.user.id),
    });
  }
}

@Controller('admin/location-change-requests')
export class AdminLocationChangeRequestsController {
  constructor(@Inject(LocationsService) private readonly locations: LocationsService) {}

  @Get()
  @UseGuards(SessionGuard)
  async list(
    @Query(new ZodValidationPipe(adminLocationChangeRequestsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = adminLocationChangeRequestsQuerySchema.parse(query);
    return adminLocationChangeRequestsResponseSchema.parse({
      requests: await this.locations.listAdminLocationChangeRequests(auth.user.id, input.status),
    });
  }

  @Post(':requestId/approve')
  @UseGuards(OriginGuard, SessionGuard)
  async approve(
    @Param('requestId', new ZodValidationPipe(locationIdSchema)) requestId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return locationChangeRequestResponseSchema.parse({
      request: await this.locations.approveLocationChangeRequest(auth.user.id, requestId),
    });
  }

  @Post(':requestId/reject')
  @UseGuards(OriginGuard, SessionGuard)
  async reject(
    @Param('requestId', new ZodValidationPipe(locationIdSchema)) requestId: string,
    @Body(new ZodValidationPipe(rejectLocationChangeRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = rejectLocationChangeRequestSchema.parse(body);
    return locationChangeRequestResponseSchema.parse({
      request: await this.locations.rejectLocationChangeRequest(
        auth.user.id,
        requestId,
        input.rejectionReason,
      ),
    });
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
