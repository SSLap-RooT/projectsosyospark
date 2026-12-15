import { AdminEmailService, managedRoute, isManager } from '../auth/admin-email.service.js';
import { ForbiddenException } from '@nestjs/common';
import {
  HttpException,
  Inject,
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import type { Response } from 'express';
import { catchError, from, mergeMap, throwError, type Observable } from 'rxjs';
import type { DatabaseClient } from '@sosyospark/database';
import type { AuthenticatedRequest } from '../auth/session.guard.js';
import { DATABASE_CLIENT } from '../tokens.js';
import { auditSnapshotFields, safeAuditMetadata } from './admin-audit-safety.js';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class AdminAuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AdminAuditInterceptor.name);
  constructor(
    @Inject(AdminEmailService) private readonly stepUp: AdminEmailService,
    @Inject(DATABASE_CLIENT) private readonly database: DatabaseClient,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const response = context.switchToHttp().getResponse<Response>();
    const user = request.auth?.user;
    const routePath: string = request.route?.path ?? '';
    if (managedRoute(routePath) && user && isManager(user.platformRole)) {
      if (!(await this.stepUp.verified(request))) {
        throw new ForbiddenException({
          code: 'ADMIN_VERIFICATION_REQUIRED',
          message: 'Yönetim paneli için e-posta doğrulaması gerekiyor.',
        });
      }
    }
    const routeSegments = routePath
      .replace(/^\/api\/v1\//, '/')
      .split('/')
      .filter(Boolean);
    const adminIndex = routeSegments.indexOf('admin');
    const newsManagement =
      routeSegments[0] === 'news' &&
      (['review', 'reporters'].includes(routeSegments[1] ?? '') || routeSegments[2] === 'decision');
    if (
      !user ||
      !['super_admin', 'province_admin', 'district_admin'].includes(user.platformRole) ||
      (adminIndex < 0 && !newsManagement)
    )
      return next.handle();
    const [actor] = await this.database.sql<
      {
        role: string;
        province_id: string | null;
        district_id: string | null;
        username: string | null;
        display_name: string | null;
      }[]
    >`
      select pra.role::text, pra.province_id, pra.district_id, up.username,
        trim(concat_ws(' ', up.first_name, up.last_name)) as display_name
      from platform_role_assignments pra left join user_profiles up on up.user_id = pra.user_id
      where pra.user_id = ${user.id} and pra.active and pra.revoked_at is null and pra.role in ('super_admin', 'province_admin', 'district_admin')
      order by case pra.role when 'super_admin' then 0 when 'province_admin' then 1 else 2 end, pra.created_at desc limit 1
    `;
    if (!actor) return next.handle();
    const requestId = randomUUID();
    const started = Date.now();
    const segments = request.path.split('/').filter(Boolean).slice(2);
    let targetType = newsManagement
      ? 'news'
      : adminIndex > 0
        ? (routeSegments[adminIndex - 1] ?? 'admin')
        : (routeSegments[adminIndex + 1] ?? 'admin');
    if (
      targetType === 'moderation' &&
      ['reports', 'sanctions'].includes(routeSegments[adminIndex + 2] ?? '')
    )
      targetType = routeSegments[adminIndex + 2]!;
    const targetId = segments.find((segment) => uuid.test(segment)) ?? null;
    const snapshot = async (identifier: string | null) => {
      const resource = auditSnapshotFields[targetType];
      if (!resource || !identifier || !uuid.test(identifier)) return null;
      const provinceColumn = resource.provinceColumn ?? 'province_id';
      const districtColumn = resource.districtColumn ?? 'district_id';
      const region =
        actor.role === 'super_admin'
          ? this.database.sql`true`
          : resource.fields.includes(provinceColumn) && resource.fields.includes(districtColumn)
            ? this.database
                .sql`${this.database.sql(provinceColumn)} = ${actor.province_id} and (${actor.role === 'province_admin'} or ${this.database.sql(districtColumn)} = ${actor.district_id})`
            : this.database.sql`false`;
      const [row] = await this.database.sql<Record<string, unknown>[]>`
        select ${this.database.sql(resource.fields)} from ${this.database.sql(resource.table)}
        where ${this.database.sql(resource.key)} = ${identifier}::uuid and ${region} limit 1
      `;
      if (row && typeof row.icon_key === 'string') {
        row.hasIcon = true;
        row.imageVersion = createHash('sha256').update(row.icon_key).digest('hex').slice(0, 20);
      }
      if (row && targetType === 'groups') {
        const interests = await this.database.sql<{ name: string }[]>`
          select i.name from group_interest_links gil join groups g on g.id = gil.group_id
          join interests i on i.id = gil.interest_id where g.public_id = ${identifier}::uuid order by i.name
        `;
        row.interestNames = interests.map((interest) => interest.name);
      }
      return row ? safeAuditMetadata(row) : null;
    };
    const before = request.method === 'GET' ? null : await snapshot(targetId);
    const body: unknown = request.body;
    const fields =
      body && typeof body === 'object' && !Buffer.isBuffer(body)
        ? (body as Record<string, unknown>)
        : {};
    const details = safeAuditMetadata({
      requestId,
      method: request.method,
      path: request.path.slice(0, 240),
      before,
      reason:
        [fields.reason, fields.resolutionNote, fields.reviewReason, fields.adminNote].find(
          (entry) => typeof entry === 'string',
        ) ?? null,
      decision:
        typeof fields.action === 'string' && /^[a-z_]{1,60}$/.test(fields.action)
          ? fields.action
          : null,
      changedFields:
        body && typeof body === 'object' && !Buffer.isBuffer(body)
          ? Object.keys(body)
              .filter((key) => !/password|secret|token|cookie|authorization/i.test(key))
              .slice(0, 50)
          : [],
    });
    const record = async (
      phase: string,
      metadata: Record<string, unknown>,
      identifier = targetId,
    ) => {
      await this.database.sql`
        insert into admin_request_audit_events(request_id, phase, actor_user_id, actor_role, actor_username,
          actor_display_name, province_id, district_id, action, target_type, target_public_id, metadata)
        values (${requestId}, ${phase}, ${user.id}, ${actor.role}, ${actor.username}, ${actor.display_name},
          ${actor.province_id}, ${actor.district_id}, ${`${request.method} ${request.route?.path ?? request.path}`.slice(0, 240)},
          ${targetType}, ${identifier}, ${JSON.stringify(safeAuditMetadata(metadata))}::jsonb)
      `;
    };
    await record('started', { ...details, outcome: 'started' });
    const finish = async (value: unknown, error?: unknown) => {
      const status =
        error instanceof HttpException ? error.getStatus() : error ? 500 : response.statusCode;
      const errorBody = error instanceof HttpException ? error.getResponse() : null;
      const errorCode =
        errorBody &&
        typeof errorBody === 'object' &&
        'code' in errorBody &&
        typeof errorBody.code === 'string' &&
        /^[A-Z0-9_]{1,80}$/.test(errorBody.code)
          ? errorBody.code
          : null;
      let identifier = targetId;
      if (!identifier && value && typeof value === 'object') {
        for (const key of [
          'group',
          'event',
          'badge',
          'application',
          'assignment',
          'sanction',
          'report',
          'news',
        ]) {
          const candidate = (value as Record<string, unknown>)[key];
          if (
            candidate &&
            typeof candidate === 'object' &&
            'publicId' in candidate &&
            typeof candidate.publicId === 'string' &&
            uuid.test(candidate.publicId)
          )
            identifier = candidate.publicId;
        }
      }
      try {
        const after = !error && request.method !== 'GET' ? await snapshot(identifier) : null;
        await record(
          'completed',
          {
            ...details,
            after,
            outcome: status < 400 ? 'success' : status < 500 ? 'denied' : 'error',
            httpStatus: status,
            code: errorCode,
            durationMs: Date.now() - started,
          },
          identifier,
        );
      } catch {
        this.logger.error(`Audit outcome unavailable; durable start retained: ${requestId}`);
      }
      return value;
    };
    return next.handle().pipe(
      mergeMap((value: unknown) => from(finish(value))),
      catchError((error: unknown) =>
        from(finish(undefined, error)).pipe(mergeMap(() => throwError(() => error))),
      ),
    );
  }
}
