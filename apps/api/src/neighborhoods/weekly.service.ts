import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  type OnModuleInit,
  type OnModuleDestroy,
  type MessageEvent,
} from '@nestjs/common';
import { Subject, filter, interval, map, merge } from 'rxjs';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import type { WeeklyQuestion } from '@sosyospark/contracts';
import { DATABASE_CLIENT } from '../tokens.js';
import { LocationsService } from '../locations/locations.service.js';
import { ModerationService } from '../moderation/moderation.service.js';

@Injectable()
export class WeeklyService implements OnModuleInit, OnModuleDestroy {
  private readonly updates = new Subject<string>();
  private unlisten?: () => Promise<void>;
  constructor(
    @Inject(DATABASE_CLIENT) private readonly db: DatabaseClient,
    @Inject(LocationsService) private readonly locations: LocationsService,
    @Inject(ModerationService) private readonly moderation: ModerationService,
  ) {}
  async onModuleInit() {
    const listener = await this.db.sql.listen('platform_question_changed', (id) =>
      this.updates.next(id),
    );
    this.unlisten = () => listener.unlisten();
  }
  async onModuleDestroy() {
    await this.unlisten?.();
    this.updates.complete();
  }
  stream(id?: string) {
    return merge(
      this.updates.pipe(
        filter((changed) => !id || changed === id),
        map((changed): MessageEvent => ({ type: 'question-changed', data: { id: changed } })),
      ),
      interval(15000).pipe(map((): MessageEvent => ({ type: 'heartbeat', data: {} }))),
    );
  }
  async districts(actor: string) {
    const s = await this.locations.buildViewerScope(actor),
      sql = this.db.sql;
    if (s.platformRole === 'standard_user') throw new ForbiddenException();
    return sql<
      { id: string; name: string }[]
    >`select d.id,p.name||' · '||d.name as name from districts d join provinces p on p.id=d.province_id where ${s.platformRole === 'super_admin' ? sql`true` : s.platformRole === 'province_admin' ? sql`p.id=${s.adminProvinceId}` : sql`d.id=${s.adminDistrictId}`} order by p.name,d.name`;
  }
  private async authorize(actor: string, district: string) {
    if (!(await this.districts(actor)).some((d) => d.id === district))
      throw new ForbiddenException();
  }
  private async notify(tx: TransactionSql, id: string) {
    await tx`select pg_notify('platform_question_changed',${id})`;
  }
  async create(actor: string, districtId: string, question: string, options: string[]) {
    await this.authorize(actor, districtId);
    await this.moderation.assertMutationAllowed(actor, 'posting');
    return this.db.sql.begin(async (tx) => {
      await tx`select id from districts where id=${districtId} for update`;
      const existing =
        await tx`select id from platform_questions where district_id=${districtId} and deleted_at is null and week_start=date_trunc('week',now() at time zone 'Europe/Istanbul')::date`;
      if (existing.length) throw new ConflictException('WEEK_ALREADY_PUBLISHED');
      const previous =
        await tx`update platform_questions set archived_at=now() where district_id=${districtId} and archived_at is null and deleted_at is null returning id`;
      const [q] =
        await tx`insert into platform_questions(district_id,week_start,question,created_by) values(${districtId},date_trunc('week',now() at time zone 'Europe/Istanbul')::date,${question},${actor}) returning id`;
      await this.insertOptions(tx, q!.id, options);
      for (const old of previous) await this.notify(tx, old.id);
      await this.notify(tx, q!.id);
      return { id: q!.id };
    });
  }
  private async insertOptions(tx: TransactionSql, id: string, options: string[]) {
    for (const [position, body] of options.entries())
      await tx`insert into platform_question_options(question_id,position,body) values(${id},${position},${body})`;
  }
  async list(districtId?: string, id?: string, viewer?: string, includeArchived = false) {
    const sql = this.db.sql;
    return sql<
      WeeklyQuestion[]
    >`select q.id,q.district_id as "districtId",pv.name||' · '||d.name as district,pv.slug as "provinceSlug",d.slug as "districtSlug",q.question,
      (q.archived_at is null) as active,q.archived_at as "closedAt",
      (select count(*)::int from platform_question_votes where question_id=q.id) as "totalVotes",
      ${viewer ? sql`(select option_id from platform_question_votes where question_id=q.id and user_id=${viewer})` : sql`null`} as "viewerOptionId",
      (select json_agg(json_build_object('id',o.id,'body',o.body,'votes',(select count(*)::int from platform_question_votes where option_id=o.id)) order by o.position) from platform_question_options o where o.question_id=q.id) as options
      from platform_questions q join districts d on d.id=q.district_id join provinces pv on pv.id=d.province_id
      where q.deleted_at is null ${districtId ? sql`and d.id=${districtId}` : sql``} ${id ? sql`and q.id=${id}` : sql``}
      ${id || includeArchived ? sql`` : sql`and q.archived_at is null`} order by pv.name,d.name,q.created_at desc`;
  }
  async current(actor: string) {
    const scope = await this.locations.buildViewerScope(actor);
    return this.list(scope.districtId, undefined, actor);
  }
  async detail(actor: string, id: string) {
    const rows = await this.list(undefined, id, actor);
    if (!rows.length) throw new NotFoundException();
    return rows[0]!;
  }
  async managed(actor: string) {
    const allowed = new Set((await this.districts(actor)).map((d) => d.id));
    return (await this.list(undefined, undefined, undefined, true)).filter((q) =>
      allowed.has(q.districtId),
    );
  }
  async vote(actor: string, id: string, option: string) {
    const scope = await this.locations.buildViewerScope(actor);
    await this.moderation.assertMutationAllowed(actor, 'posting');
    await this.db.sql.begin(async (tx) => {
      const [q] =
        await tx`select district_id,archived_at,deleted_at from platform_questions where id=${id} for update`;
      if (!q || q.deleted_at) throw new NotFoundException();
      if (q.district_id !== scope.districtId) throw new ForbiddenException();
      if (q.archived_at) throw new ConflictException('QUESTION_CLOSED');
      const [o] =
        await tx`select id from platform_question_options where id=${option} and question_id=${id}`;
      if (!o) throw new BadRequestException();
      await tx`insert into platform_question_votes(question_id,option_id,user_id) values(${id},${option},${actor}) on conflict(question_id,user_id) do nothing`;
      await this.notify(tx, id);
    });
    return this.detail(actor, id);
  }
  async update(
    actor: string,
    id: string,
    question: string,
    options: string[],
    resetVotes: boolean,
  ) {
    const current = (await this.list(undefined, id))[0];
    if (!current) throw new NotFoundException();
    await this.authorize(actor, current.districtId);
    await this.moderation.assertMutationAllowed(actor, 'posting');
    await this.db.sql.begin(async (tx) => {
      const [q] =
        await tx`select id from platform_questions where id=${id} and deleted_at is null for update`;
      if (!q) throw new NotFoundException();
      const old =
        await tx`select body from platform_question_options where question_id=${id} order by position`;
      if (JSON.stringify(old.map((o) => o.body)) !== JSON.stringify(options)) {
        const votes =
          await tx`select user_id from platform_question_votes where question_id=${id} limit 1`;
        if (votes.length && !resetVotes)
          throw new ConflictException('VOTE_RESET_CONFIRMATION_REQUIRED');
        await tx`delete from platform_question_options where question_id=${id}`;
        await this.insertOptions(tx, id, options);
      }
      await tx`update platform_questions set question=${question} where id=${id}`;
      await this.notify(tx, id);
    });
    return { ok: true };
  }
  async remove(actor: string, id: string) {
    const current = (await this.list(undefined, id))[0];
    if (!current) throw new NotFoundException();
    await this.authorize(actor, current.districtId);
    await this.db.sql.begin(async (tx) => {
      await tx`update platform_questions set deleted_at=now() where id=${id} and deleted_at is null`;
      await this.notify(tx, id);
    });
    return { ok: true };
  }
}
