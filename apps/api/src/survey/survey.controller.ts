import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  adminInterestCategoriesResponseSchema,
  adminInterestCategoryRequestSchema,
  adminInterestRequestSchema,
  adminInterestPatchRequestSchema,
  adminInterestsResponseSchema,
  adminSurveyOptionRequestSchema,
  adminSurveyOptionPatchRequestSchema,
  adminSurveyOptionWeightsRequestSchema,
  adminSurveyOptionsResponseSchema,
  adminSurveyQuestionRequestSchema,
  adminSurveyQuestionPatchRequestSchema,
  adminSurveyQuestionsResponseSchema,
  interestScoresResponseSchema,
  memberInterestsResponseSchema,
  submitSurveyAnswersRequestSchema,
  surveyQuestionsResponseSchema,
  surveySubmitResponseSchema,
  updateMemberInterestsRequestSchema,
} from '@sosyospark/contracts';
import type { SessionUser } from '@sosyospark/contracts';
import type { Response } from 'express';
import { OriginGuard } from '../auth/origin.guard.js';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { LocationsService } from '../locations/locations.service.js';
import { SurveyService } from './survey.service.js';

@Controller('survey')
@UseGuards(SessionGuard, MemberAccountGuard)
export class SurveyController {
  constructor(@Inject(SurveyService) private readonly survey: SurveyService) {}

  @Get()
  async questions(
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return surveyQuestionsResponseSchema.parse(await this.survey.memberQuestions(auth.user.id));
  }

  @Get('scores')
  async scores(
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return interestScoresResponseSchema.parse({ scores: await this.survey.scores(auth.user.id) });
  }

  @Get('interests')
  async interests(
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return memberInterestsResponseSchema.parse(await this.survey.memberInterests(auth.user.id));
  }

  @Put('interests')
  @UseGuards(OriginGuard)
  async updateInterests(
    @Body(new ZodValidationPipe(updateMemberInterestsRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return memberInterestsResponseSchema.parse(
      await this.survey.updateMemberInterests(
        auth.user.id,
        updateMemberInterestsRequestSchema.parse(body),
      ),
    );
  }

  @Post('selection')
  @UseGuards(OriginGuard)
  async completeSelection(
    @Body(new ZodValidationPipe(updateMemberInterestsRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return memberInterestsResponseSchema.parse(
      await this.survey.updateMemberInterests(
        auth.user.id,
        updateMemberInterestsRequestSchema.parse(body),
        true,
      ),
    );
  }

  @Post('answers')
  @UseGuards(OriginGuard)
  async submit(
    @Body(new ZodValidationPipe(submitSurveyAnswersRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    return surveySubmitResponseSchema.parse(
      await this.survey.submit(
        auth.user.id,
        auth.user.accountKind,
        submitSurveyAnswersRequestSchema.parse(body),
      ),
    );
  }
}

@Controller('admin/survey')
@UseGuards(SessionGuard)
export class AdminSurveyController {
  constructor(
    @Inject(SurveyService) private readonly survey: SurveyService,
    @Inject(LocationsService) private readonly locations: LocationsService,
  ) {}

  @Get('categories')
  async categories(
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminInterestCategoriesResponseSchema.parse(await this.survey.adminCategories(scope));
  }

  @Post('categories')
  @UseGuards(OriginGuard)
  async createCategory(
    @Body(new ZodValidationPipe(adminInterestCategoryRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminInterestCategoriesResponseSchema.parse(
      await this.survey.adminCreateCategory(scope, adminInterestCategoryRequestSchema.parse(body)),
    );
  }

  @Patch('categories/:publicId')
  @UseGuards(OriginGuard)
  async patchCategory(
    @Param('publicId') publicId: string,
    @Body()
    body: { name?: string; description?: string | null; active?: boolean; position?: number },
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminInterestCategoriesResponseSchema.parse(
      await this.survey.adminPatchCategory(scope, publicId, body),
    );
  }

  @Get('interests')
  async interests(
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminInterestsResponseSchema.parse(await this.survey.adminInterests(scope));
  }

  @Post('interests')
  @UseGuards(OriginGuard)
  async createInterest(
    @Body(new ZodValidationPipe(adminInterestRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminInterestsResponseSchema.parse(
      await this.survey.adminCreateInterest(scope, adminInterestRequestSchema.parse(body)),
    );
  }

  @Patch('interests/:publicId')
  @UseGuards(OriginGuard)
  async patchInterest(
    @Param('publicId', ParseUUIDPipe) publicId: string,
    @Body(new ZodValidationPipe(adminInterestPatchRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminInterestsResponseSchema.parse(
      await this.survey.adminPatchInterest(
        scope,
        publicId,
        adminInterestPatchRequestSchema.parse(body),
      ),
    );
  }

  @Delete('interests/:publicId')
  @UseGuards(OriginGuard)
  async deleteInterest(
    @Param('publicId', ParseUUIDPipe) publicId: string,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminInterestsResponseSchema.parse(
      await this.survey.adminDeleteInterest(scope, publicId),
    );
  }

  @Get('questions')
  async questions(
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminSurveyQuestionsResponseSchema.parse(await this.survey.adminQuestions(scope));
  }

  @Post('questions')
  @UseGuards(OriginGuard)
  async createQuestion(
    @Body(new ZodValidationPipe(adminSurveyQuestionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminSurveyQuestionsResponseSchema.parse(
      await this.survey.adminCreateQuestion(scope, adminSurveyQuestionRequestSchema.parse(body)),
    );
  }

  @Patch('questions/:publicId')
  @UseGuards(OriginGuard)
  async patchQuestion(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(adminSurveyQuestionPatchRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminSurveyQuestionsResponseSchema.parse(
      await this.survey.adminPatchQuestion(
        scope,
        publicId,
        adminSurveyQuestionPatchRequestSchema.parse(body),
      ),
    );
  }

  @Get('options')
  async options(
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminSurveyOptionsResponseSchema.parse(await this.survey.adminOptions(scope));
  }

  @Post('options')
  @UseGuards(OriginGuard)
  async createOption(
    @Body(new ZodValidationPipe(adminSurveyOptionRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminSurveyOptionsResponseSchema.parse(
      await this.survey.adminCreateOption(scope, adminSurveyOptionRequestSchema.parse(body)),
    );
  }

  @Patch('options/:publicId')
  @UseGuards(OriginGuard)
  async patchOption(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(adminSurveyOptionPatchRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    return adminSurveyOptionsResponseSchema.parse(
      await this.survey.adminPatchOption(
        scope,
        publicId,
        adminSurveyOptionPatchRequestSchema.parse(body),
      ),
    );
  }

  @Put('options/:publicId/weights')
  @UseGuards(OriginGuard)
  async setWeights(
    @Param('publicId') publicId: string,
    @Body(new ZodValidationPipe(adminSurveyOptionWeightsRequestSchema)) body: unknown,
    @CurrentAuth() auth: { user: SessionUser },
    @Res({ passthrough: true }) res: Response,
  ) {
    setNoStore(res);
    const scope = await this.locations.buildViewerScope(auth.user.id);
    const parsed = adminSurveyOptionWeightsRequestSchema.parse(body);
    return adminSurveyOptionsResponseSchema.parse(
      await this.survey.adminSetWeights(scope, publicId, parsed.weights),
    );
  }
}

function setNoStore(res: Response) {
  res.setHeader('Cache-Control', 'no-store');
}
