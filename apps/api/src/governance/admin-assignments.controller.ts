import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  communityAssignmentsQuerySchema,
  communityAssignmentsResponseSchema,
  communityOkResponseSchema,
  revokeCommunityAssignmentSchema,
  type SessionUser,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import type { Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { DATABASE_CLIENT } from '../tokens.js';
import { listAdminAssignments, revokeAdminAssignment } from './admin-assignments.js';

@Controller('admin/community-assignments')
@UseGuards(SessionGuard)
export class AdminAssignmentsController {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get()
  async list(
    @Query(new ZodValidationPipe(communityAssignmentsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Cache-Control', 'no-store');
    const scope = await this.locations.buildViewerScopeFromSession(auth.user);
    return communityAssignmentsResponseSchema.parse(
      await listAdminAssignments(
        this.database,
        scope,
        communityAssignmentsQuerySchema.parse(query),
      ),
    );
  }

  @Post(':publicId/revoke')
  @UseGuards(OriginGuard)
  async revoke(
    @Param('publicId', new ParseUUIDPipe()) publicId: string,
    @Body(new ZodValidationPipe(revokeCommunityAssignmentSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) response: Response,
  ) {
    response.setHeader('Cache-Control', 'no-store');
    const scope = await this.locations.buildViewerScopeFromSession(auth.user);
    return communityOkResponseSchema.parse(
      await revokeAdminAssignment(
        this.database,
        scope,
        publicId,
        revokeCommunityAssignmentSchema.parse(body),
      ),
    );
  }
}
