import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  adminAssignCommunityRoleRequestSchema,
  communityApplicationDecisionRequestSchema,
  communityApplicationResponseSchema,
  communityApplicationsQuerySchema,
  communityApplicationsResponseSchema,
  communityAssignmentsResponseSchema,
  communityOkResponseSchema,
  createCommunityApplicationRequestSchema,
} from '@sosyospark/contracts';
import type { SessionUser } from '@sosyospark/contracts';
import type { Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { GovernanceService } from './governance.service.js';

@Controller('community-applications')
@UseGuards(SessionGuard, MemberAccountGuard)
export class CommunityApplicationsController {
  constructor(
    @Inject(GovernanceService) private readonly governance: GovernanceService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get('mine')
  async mine(
    @Query(new ZodValidationPipe(communityApplicationsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = communityApplicationsQuerySchema.parse(query);
    return communityApplicationsResponseSchema.parse(
      await this.governance.mine(auth.user.id, input.limit, input.cursor),
    );
  }

  @Get('assignments')
  async assignments(
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return communityAssignmentsResponseSchema.parse(
      await this.governance.myAssignments(auth.user.id),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(OriginGuard)
  async create(
    @Body(new ZodValidationPipe(createCommunityApplicationRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return communityApplicationResponseSchema.parse({
      application: await this.governance.apply(
        scope,
        auth.user.accountKind,
        auth.user.status,
        createCommunityApplicationRequestSchema.parse(body),
      ),
    });
  }
}

@Controller('admin/community-applications')
@UseGuards(SessionGuard)
export class AdminCommunityApplicationsController {
  constructor(
    @Inject(GovernanceService) private readonly governance: GovernanceService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get()
  async list(
    @Query(new ZodValidationPipe(communityApplicationsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = communityApplicationsQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return communityApplicationsResponseSchema.parse(await this.governance.adminList(scope, input));
  }

  @Post('assign')
  @UseGuards(OriginGuard)
  async assign(
    @Body(new ZodValidationPipe(adminAssignCommunityRoleRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    await this.governance.adminAssign(scope, adminAssignCommunityRoleRequestSchema.parse(body));
    return communityOkResponseSchema.parse({ ok: true });
  }

  @Post(':publicId/approve')
  @UseGuards(OriginGuard)
  async approve(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(communityApplicationDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return communityApplicationResponseSchema.parse({
      application: await this.governance.approve(
        scope,
        publicId,
        communityApplicationDecisionRequestSchema.parse(body),
      ),
    });
  }

  @Post(':publicId/reject')
  @UseGuards(OriginGuard)
  async reject(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(communityApplicationDecisionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return communityApplicationResponseSchema.parse({
      application: await this.governance.reject(
        scope,
        publicId,
        communityApplicationDecisionRequestSchema.parse(body),
      ),
    });
  }
}

function setNoStore(res: Response) {
  res.setHeader('Cache-Control', 'no-store');
}
