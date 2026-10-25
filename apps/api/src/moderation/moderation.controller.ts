import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  adminAuditLogResponseSchema,
  adminDashboardResponseSchema,
  adminUserResponseSchema,
  adminUsersQuerySchema,
  adminUsersResponseSchema,
  auditLogQuerySchema,
  createEventDmReportSchema,
  createModerationAppealSchema,
  createModerationReportSchema,
  createModerationSanctionSchema,
  dismissModerationReportSchema,
  moderationAppealResponseSchema,
  moderationAppealsResponseSchema,
  moderationReasonsResponseSchema,
  moderationReportResponseSchema,
  moderationReportsResponseSchema,
  moderationSanctionResponseSchema,
  moderationSanctionsResponseSchema,
  resolveModerationReportSchema,
  removeReportedMessageSchema,
  reviewModerationAppealSchema,
  revokeModerationSanctionSchema,
  suspiciousUploadsQuerySchema,
  suspiciousUploadsResponseSchema,
} from '@sosyospark/contracts';
import { z } from 'zod';
import type { Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { ModerationService } from './moderation.service.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';

const cursorQuerySchema = z.object({
  cursor: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
const adminReportsQuerySchema = cursorQuerySchema.extend({
  status: z.enum(['open', 'reviewing', 'resolved', 'dismissed']).optional(),
});

@Controller('reports')
export class ReportsController {
  constructor(
    @Inject(ModerationService) private readonly moderation: ModerationService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get('reasons')
  @UseGuards(SessionGuard)
  reasons(@Res({ passthrough: true }) res: Response) {
    setNoStore(res);
    return moderationReasonsResponseSchema.parse(this.moderation.reasons());
  }

  @Post()
  @HttpCode(201)
  @UseGuards(OriginGuard, SessionGuard)
  async create(
    @Body(new ZodValidationPipe(createModerationReportSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return moderationReportResponseSchema.parse(
      await this.moderation.createReport(scope, createModerationReportSchema.parse(body)),
    );
  }

  @Post('event-conversations/:conversationPublicId/peer')
  @HttpCode(201)
  @UseGuards(OriginGuard, SessionGuard)
  async createEventConversationPeerReport(
    @Param('conversationPublicId') conversationPublicId: string,
    @Body(new ZodValidationPipe(createEventDmReportSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return moderationReportResponseSchema.parse(
      await this.moderation.createEventConversationPeerReport(
        scope,
        conversationPublicId,
        createEventDmReportSchema.parse(body),
      ),
    );
  }

  @Post('event-conversations/:conversationPublicId/messages/:messagePublicId')
  @HttpCode(201)
  @UseGuards(OriginGuard, SessionGuard)
  async createEventConversationMessageReport(
    @Param('conversationPublicId') conversationPublicId: string,
    @Param('messagePublicId') messagePublicId: string,
    @Body(new ZodValidationPipe(createEventDmReportSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return moderationReportResponseSchema.parse(
      await this.moderation.createEventConversationMessageReport(
        scope,
        conversationPublicId,
        messagePublicId,
        createEventDmReportSchema.parse(body),
      ),
    );
  }

  @Get('mine')
  @UseGuards(SessionGuard)
  async mine(
    @Query(new ZodValidationPipe(cursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = cursorQuerySchema.parse(query);
    return moderationReportsResponseSchema.parse(
      await this.moderation.mine(auth.user.id, input.limit, input.cursor),
    );
  }
}

@Controller('appeals')
export class AppealsController {
  constructor(@Inject(ModerationService) private readonly moderation: ModerationService) {}

  @Post()
  @HttpCode(201)
  @UseGuards(OriginGuard, SessionGuard)
  async create(
    @Body(new ZodValidationPipe(createModerationAppealSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return moderationAppealResponseSchema.parse(
      await this.moderation.createAppeal(auth.user.id, createModerationAppealSchema.parse(body)),
    );
  }

  @Get('mine')
  @UseGuards(SessionGuard)
  async mine(
    @Query(new ZodValidationPipe(cursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = cursorQuerySchema.parse(query);
    return moderationAppealsResponseSchema.parse(
      await this.moderation.myAppeals(auth.user.id, input.limit, input.cursor),
    );
  }
}

@Controller('admin')
export class AdminController {
  constructor(
    @Inject(ModerationService) private readonly moderation: ModerationService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get('dashboard')
  @UseGuards(SessionGuard)
  async dashboard(
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminDashboardResponseSchema.parse(await this.moderation.dashboard(scope));
  }

  @Get('users')
  @UseGuards(SessionGuard)
  async users(
    @Query(new ZodValidationPipe(adminUsersQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminUsersResponseSchema.parse(
      await this.moderation.adminUsers(scope, adminUsersQuerySchema.parse(query)),
    );
  }

  @Get('users/:publicId')
  @UseGuards(SessionGuard)
  async user(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminUserResponseSchema.parse(await this.moderation.adminUser(scope, publicId));
  }

  @Get('audit')
  @UseGuards(SessionGuard)
  async audit(
    @Query(new ZodValidationPipe(auditLogQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminAuditLogResponseSchema.parse(
      await this.moderation.auditEvents(scope, auditLogQuerySchema.parse(query)),
    );
  }

  @Get('suspicious-uploads')
  @UseGuards(SessionGuard)
  async suspiciousUploads(
    @Query(new ZodValidationPipe(suspiciousUploadsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return suspiciousUploadsResponseSchema.parse(
      await this.moderation.suspiciousUploads(scope, suspiciousUploadsQuerySchema.parse(query)),
    );
  }
}

@Controller('admin/moderation')
export class AdminModerationController {
  constructor(
    @Inject(ModerationService) private readonly moderation: ModerationService,
    @Inject(LocationsService) private readonly locations: LocationsService,
    @Inject(ObjectStorageService) private readonly storage: ObjectStorageService,
  ) {}

  @Get('reports/:publicId/media/:mediaId')
  @UseGuards(SessionGuard)
  async media(
    @Param('publicId') publicId: string,
    @Param('mediaId') mediaId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const key = await this.moderation.reportMediaKey(
      scope,
      z.string().uuid().parse(publicId),
      z.string().uuid().parse(mediaId),
    );
    const result = await this.storage.getObject(key, { original: true });
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return result.file;
  }

  @Get('reports')
  @UseGuards(SessionGuard)
  async reports(
    @Query(new ZodValidationPipe(adminReportsQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const parsed = adminReportsQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return moderationReportsResponseSchema.parse(
      await this.moderation.reports(
        scope,
        Number(parsed.limit ?? 20),
        parsed.cursor,
        parsed.status,
      ),
    );
  }

  @Get('reports/:publicId')
  @UseGuards(SessionGuard)
  async report(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return moderationReportResponseSchema.parse(await this.moderation.report(scope, publicId));
  }

  @Post('reports/:publicId/assign')
  @UseGuards(OriginGuard, SessionGuard)
  async assignReport(
    @Param('publicId') publicId: string,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return moderationReportResponseSchema.parse(
      await this.moderation.assignReport(scope, publicId),
    );
  }

  @Post('reports/:publicId/dismiss')
  @UseGuards(OriginGuard, SessionGuard)
  async dismissReport(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(dismissModerationReportSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return moderationReportResponseSchema.parse(
      await this.moderation.dismissReport(
        scope,
        publicId,
        dismissModerationReportSchema.parse(body),
      ),
    );
  }

  @Post('reports/:publicId/remove-message')
  @HttpCode(200)
  @UseGuards(OriginGuard, SessionGuard)
  async removeReportedMessage(
    @Param('publicId', new ZodValidationPipe(z.string().uuid())) publicId: string,
    @Body(new ZodValidationPipe(removeReportedMessageSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return moderationReportResponseSchema.parse(
      await this.moderation.removeReportedMessage(
        scope,
        publicId,
        removeReportedMessageSchema.parse(body),
      ),
    );
  }

  @Post('reports/:publicId/resolve')
  @UseGuards(OriginGuard, SessionGuard)
  async resolveReport(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(resolveModerationReportSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return moderationReportResponseSchema.parse(
      await this.moderation.resolveReport(
        scope,
        publicId,
        resolveModerationReportSchema.parse(body),
      ),
    );
  }

  @Get('sanctions')
  @UseGuards(SessionGuard)
  async sanctions(
    @Query(new ZodValidationPipe(cursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = cursorQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return moderationSanctionsResponseSchema.parse(
      await this.moderation.sanctions(scope, input.limit, input.cursor),
    );
  }

  @Post('sanctions')
  @HttpCode(201)
  @UseGuards(OriginGuard, SessionGuard)
  async createSanction(
    @Body(new ZodValidationPipe(createModerationSanctionSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return moderationSanctionResponseSchema.parse(
      await this.moderation.createSanction(scope, createModerationSanctionSchema.parse(body)),
    );
  }

  @Post('sanctions/:publicId/revoke')
  @UseGuards(OriginGuard, SessionGuard)
  async revokeSanction(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(revokeModerationSanctionSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return moderationSanctionResponseSchema.parse(
      await this.moderation.revokeSanction(
        scope,
        publicId,
        revokeModerationSanctionSchema.parse(body).reason,
      ),
    );
  }

  @Get('appeals')
  @UseGuards(SessionGuard)
  async appeals(
    @Query(new ZodValidationPipe(cursorQuerySchema)) query: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const input = cursorQuerySchema.parse(query);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return moderationAppealsResponseSchema.parse(
      await this.moderation.appeals(scope, input.limit, input.cursor),
    );
  }

  @Post('appeals/:publicId/approve')
  @UseGuards(OriginGuard, SessionGuard)
  async approveAppeal(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(reviewModerationAppealSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return moderationAppealResponseSchema.parse(
      await this.moderation.decideAppeal(
        scope,
        publicId,
        'approved',
        reviewModerationAppealSchema.parse(body).reviewNote,
      ),
    );
  }

  @Post('appeals/:publicId/reject')
  @UseGuards(OriginGuard, SessionGuard)
  async rejectAppeal(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(reviewModerationAppealSchema)) body: unknown,
    @CurrentAuth() auth: { user: { id: string } },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return moderationAppealResponseSchema.parse(
      await this.moderation.decideAppeal(
        scope,
        publicId,
        'rejected',
        reviewModerationAppealSchema.parse(body).reviewNote,
      ),
    );
  }
}

function setNoStore(res: Response): void {
  res.setHeader('Cache-Control', 'no-store');
}
