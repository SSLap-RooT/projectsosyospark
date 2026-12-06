import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  editorialAgentInputSchema,
  editorialAgentToggleSchema,
  editorialAgentUpdateSchema,
  type SessionUser,
} from '@sosyospark/contracts';
import { OriginGuard } from '../auth/origin.guard.js';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { EditorialAgentsService } from './editorial-agents.service.js';

@Controller('admin/editorial-news/agents')
@UseGuards(SessionGuard, OriginGuard)
export class EditorialAgentsController {
  constructor(@Inject(EditorialAgentsService) private readonly agents: EditorialAgentsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@CurrentAuth() auth: { user: SessionUser }) {
    return this.agents.list(auth.user.id);
  }

  @Post()
  @Header('Cache-Control', 'private, no-store')
  create(
    @CurrentAuth() auth: { user: SessionUser },
    @Body(new ZodValidationPipe(editorialAgentInputSchema)) input: unknown,
  ) {
    return this.agents.save(auth.user.id, editorialAgentInputSchema.parse(input));
  }

  @Post('status')
  @Header('Cache-Control', 'private, no-store')
  toggle(
    @CurrentAuth() auth: { user: SessionUser },
    @Body(new ZodValidationPipe(editorialAgentToggleSchema)) input: unknown,
  ) {
    return this.agents.toggle(auth.user.id, editorialAgentToggleSchema.parse(input));
  }

  @Patch(':id')
  @Header('Cache-Control', 'private, no-store')
  edit(
    @CurrentAuth() auth: { user: SessionUser },
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(editorialAgentUpdateSchema)) input: unknown,
  ) {
    const { expectedVersion, ...changes } = editorialAgentUpdateSchema.parse(input);
    return this.agents.save(auth.user.id, changes, { id, version: expectedVersion });
  }
}
