import {
  Body,
  Controller,
  Header,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
  Sse,
} from '@nestjs/common';
import {
  neighborhoodCategory,
  neighborhoodPostInput,
  weeklyQuestionInput,
  weeklyQuestionEditInput,
  type NeighborhoodCategory,
  type NeighborhoodDraft,
  type SessionUser,
} from '@sosyospark/contracts';
import { z } from 'zod';
import { SessionGuard, CurrentAuth } from '../auth/session.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { MemberAccountGuard } from '../auth/account-kind.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { NeighborhoodsService } from './neighborhoods.service.js';
import { WeeklyService } from './weekly.service.js';

type Auth = { user: SessionUser };
const valid = (s: z.ZodType) => new ZodValidationPipe(s);
@Controller('neighborhood')
@UseGuards(SessionGuard, OriginGuard, MemberAccountGuard)
export class NeighborhoodController {
  constructor(
    @Inject(NeighborhoodsService) private readonly service: NeighborhoodsService,
    @Inject(WeeklyService) private readonly weekly: WeeklyService,
  ) {}
  @Get('settings') @Header('Cache-Control', 'private, no-store') settings(@CurrentAuth() a: Auth) {
    return this.service.settings(a.user.id);
  }
  @Get('choices') @Header('Cache-Control', 'private, no-store') choices(@CurrentAuth() a: Auth) {
    return this.service.choices(a.user.id);
  }
  @Post('selection') select(
    @CurrentAuth() a: Auth,
    @Body(
      valid(
        z.object({
          id: z.number().int().positive(),
          reason: z.string().trim().min(3).max(250).optional(),
        }),
      ),
    )
    b: { id: number; reason?: string },
  ) {
    return this.service.select(a.user.id, b.id, b.reason);
  }
  @Get('posts') @Header('Cache-Control', 'private, no-store') posts(
    @CurrentAuth() a: Auth,
    @Query(
      valid(
        z.object({
          category: neighborhoodCategory.optional(),
          cursor: z.uuid().optional(),
          limit: z.coerce.number().int().min(1).max(50).default(20),
        }),
      ),
    )
    q: { category?: NeighborhoodCategory; cursor?: string; limit: number },
  ) {
    return this.service.feed(a.user.id, q.category, q.cursor, q.limit);
  }
  @Post('posts') create(
    @CurrentAuth() a: Auth,
    @Body(valid(neighborhoodPostInput)) b: NeighborhoodDraft,
  ) {
    return this.service.create(a.user.id, b);
  }
  @Get('posts/:id/replies') @Header('Cache-Control', 'private, no-store') replies(
    @CurrentAuth() a: Auth,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('cursor', valid(z.uuid().optional())) cursor?: string,
  ) {
    return this.service.replies(a.user.id, id, cursor);
  }
  @Post('posts/:id/replies') reply(
    @CurrentAuth() a: Auth,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(valid(z.object({ body: z.string().trim().min(1).max(600) }))) b: { body: string },
  ) {
    return this.service.reply(a.user.id, id, b.body);
  }
  @Post('posts/:id/response') response(
    @CurrentAuth() a: Auth,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(valid(z.object({ choice: z.number().int().min(0).max(2).nullable() })))
    b: { choice: number | null },
  ) {
    return this.service.respond(a.user.id, id, b.choice);
  }
  @Get('weekly') @Header('Cache-Control', 'private, no-store') current(@CurrentAuth() a: Auth) {
    return this.weekly.current(a.user.id);
  }
  @Get('weekly/:id') @Header('Cache-Control', 'private, no-store') question(
    @CurrentAuth() a: Auth,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.weekly.detail(a.user.id, id);
  }
  @Post('weekly/:id/vote') vote(
    @CurrentAuth() a: Auth,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(valid(z.object({ optionId: z.uuid() }))) b: { optionId: string },
  ) {
    return this.weekly.vote(a.user.id, id, b.optionId);
  }
}
@Controller('admin/neighborhood')
@UseGuards(SessionGuard, OriginGuard)
export class AdminNeighborhoodController {
  constructor(
    @Inject(NeighborhoodsService) private readonly service: NeighborhoodsService,
    @Inject(WeeklyService) private readonly weekly: WeeklyService,
  ) {}
  @Get('requests') @Header('Cache-Control', 'private, no-store') requests(@CurrentAuth() a: Auth) {
    return this.service.requests(a.user.id);
  }
  @Post('requests/:id') review(
    @CurrentAuth() a: Auth,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(valid(z.object({ approve: z.boolean() }))) b: { approve: boolean },
  ) {
    return this.service.review(a.user.id, id, b.approve);
  }
  @Get('districts') @Header('Cache-Control', 'private, no-store') districts(
    @CurrentAuth() a: Auth,
  ) {
    return this.weekly.districts(a.user.id);
  }
  @Post('weekly') publish(
    @CurrentAuth() a: Auth,
    @Body(valid(weeklyQuestionInput)) b: z.infer<typeof weeklyQuestionInput>,
  ) {
    return this.weekly.create(a.user.id, b.districtId, b.question, b.options);
  }
  @Get('weekly') @Header('Cache-Control', 'private, no-store') questions(@CurrentAuth() a: Auth) {
    return this.weekly.managed(a.user.id);
  }
  @Post('weekly/:id/edit') edit(
    @CurrentAuth() a: Auth,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(valid(weeklyQuestionEditInput)) b: z.infer<typeof weeklyQuestionEditInput>,
  ) {
    return this.weekly.update(a.user.id, id, b.question, b.options, b.resetVotes);
  }
  @Post('weekly/:id/delete') remove(
    @CurrentAuth() a: Auth,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.weekly.remove(a.user.id, id);
  }
}
@Controller('public/weekly-questions')
export class PublicWeeklyController {
  constructor(@Inject(WeeklyService) private readonly weekly: WeeklyService) {}
  @Get() @Header('Cache-Control', 'private, no-store') list(
    @Query('post', valid(z.uuid().optional())) id?: string,
  ) {
    return this.weekly.list(undefined, id);
  }
  @Sse('stream')
  @Header('Cache-Control', 'no-store')
  @Header('X-Accel-Buffering', 'no')
  stream(@Query('post', valid(z.uuid().optional())) id?: string) {
    return this.weekly.stream(id);
  }
}
