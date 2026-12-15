import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Inject,
  Put,
  Query,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import {
  androidPolicySchema,
  androidVersionCodeSchema,
  androidVersionCheckSchema,
  type SessionUser,
} from '@sosyospark/contracts';
import type { DatabaseClient } from '@sosyospark/database';
import { z } from 'zod';
import { CurrentAuth, SessionGuard } from '../auth/session.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DATABASE_CLIENT } from '../tokens.js';
import { MobileEnabledGuard } from './mobile.controller.js';

const querySchema = z
  .object({
    versionCode: z
      .string()
      .regex(/^[1-9]\d{0,9}$/)
      .transform(Number)
      .pipe(androidVersionCodeSchema),
  })
  .strict();

@Controller()
export class AndroidPolicyController {
  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  private async policy() {
    const [row] = await this.database
      .sql`select minimum_version_code as "minimumVersionCode", revision from android_release_policy where singleton`;
    if (!row) throw new ServiceUnavailableException();
    return androidPolicySchema.parse(row);
  }

  @Get('mobile/android-version')
  @UseGuards(MobileEnabledGuard)
  @Header('Cache-Control', 'no-store')
  async check(@Query(new ZodValidationPipe(querySchema)) input: { versionCode: number }) {
    const { minimumVersionCode } = await this.policy();
    return androidVersionCheckSchema.parse({
      versionCode: input.versionCode,
      minimumVersionCode,
      updateRequired: input.versionCode < minimumVersionCode,
    });
  }

  @Get('admin/android-version')
  @UseGuards(SessionGuard)
  @Header('Cache-Control', 'private, no-store')
  async read(@CurrentAuth() auth: { user: SessionUser }) {
    if (auth.user.platformRole !== 'super_admin') throw new ForbiddenException();
    return this.policy();
  }

  @Put('admin/android-version')
  @UseGuards(OriginGuard, SessionGuard)
  @Header('Cache-Control', 'private, no-store')
  async save(
    @CurrentAuth() auth: { user: SessionUser },
    @Body(new ZodValidationPipe(androidPolicySchema)) input: unknown,
  ) {
    if (auth.user.platformRole !== 'super_admin') throw new ForbiddenException();
    const { minimumVersionCode, revision } = androidPolicySchema.parse(input);
    return this.database.sql.begin(async (tx) => {
      const [admin] =
        await tx`select r.id from platform_role_assignments r join users u on u.id=r.user_id
       where r.user_id=${auth.user.id} and r.role='super_admin' and r.active and r.revoked_at is null and u.status='active' for share of r,u`;
      if (!admin) throw new ForbiddenException();
      const [previous] =
        await tx`select minimum_version_code as "minimumVersionCode",revision from android_release_policy where singleton for update`;
      if (!previous) throw new ServiceUnavailableException();
      if (previous.revision !== revision)
        throw new ConflictException({ code: 'ANDROID_POLICY_CHANGED' });
      if (previous.minimumVersionCode === minimumVersionCode)
        return androidPolicySchema.parse(previous);
      const [saved] =
        await tx`update android_release_policy set minimum_version_code=${minimumVersionCode},revision=revision+1
         where singleton returning minimum_version_code as "minimumVersionCode",revision`;
      await tx`insert into admin_audit_events(actor_user_id,actor_role,action,target_type,metadata)
        values(${auth.user.id},'super_admin','android.minimum_version_changed','android_release_policy',
          ${JSON.stringify({ previous: previous.minimumVersionCode, minimumVersionCode, revision: revision + 1 })}::jsonb)`;
      return androidPolicySchema.parse(saved);
    });
  }
}
