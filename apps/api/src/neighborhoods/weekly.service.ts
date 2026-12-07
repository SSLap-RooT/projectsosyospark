import { ConflictException, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import type { DatabaseClient } from '@sosyospark/database';
import type { WeeklyQuestion } from '@sosyospark/contracts';
import { DATABASE_CLIENT } from '../tokens.js';
import { LocationsService } from '../locations/locations.service.js';
import { ModerationService } from '../moderation/moderation.service.js';

@Injectable()
export class WeeklyService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly db: DatabaseClient,
    @Inject(LocationsService) private readonly locations: LocationsService,
    @Inject(ModerationService) private readonly moderation: ModerationService,
  ) {}
  async districts(actor: string) {
    const s = await this.locations.buildViewerScope(actor),
      sql = this.db.sql;
    if (s.platformRole === 'standard_user') throw new ForbiddenException();
    return sql<
      { id: string; name: string }[]
    >`select d.id,p.name||' · '||d.name as name from districts d join provinces p on p.id=d.province_id where ${s.platformRole === 'super_admin' ? sql`true` : s.platformRole === 'province_admin' ? sql`p.id=${s.adminProvinceId}` : sql`d.id=${s.adminDistrictId}`} order by p.name,d.name`;
  }
  async create(actor: string, districtId: string, question: string, options: string[]) {
    if (!(await this.districts(actor)).some((d) => d.id === districtId))
      throw new ForbiddenException();
    await this.moderation.assertMutationAllowed(actor, 'posting');
    return this.db.sql.begin(async (tx) => {
      const [post] =
        await tx`insert into posts(author_user_id,province_id,district_id,scope,visibility,kind,body) select ${actor},province_id,id,'district','public','poll',${question} from districts where id=${districtId} returning id,public_id`;
      const [week] =
        await tx`insert into district_weekly_questions(district_id,week_start,post_id) values(${districtId},date_trunc('week',now() at time zone 'Europe/Istanbul')::date,${post!.id}) on conflict do nothing returning week_start`;
      if (!week) throw new ConflictException('WEEK_ALREADY_PUBLISHED');
      const [poll] =
        await tx`insert into post_polls(post_id,question,closes_at) values(${post!.id},${question},(date_trunc('week',now() at time zone 'Europe/Istanbul')+interval '1 week') at time zone 'Europe/Istanbul') returning id`;
      for (const [position, body] of options.entries())
        await tx`insert into post_poll_options(poll_id,position,body) values(${poll!.id},${position},${body})`;
      return { id: post!.public_id };
    });
  }
  async list(districtId?: string, postId?: string, viewer?: string) {
    const sql = this.db.sql;
    return sql<
      WeeklyQuestion[]
    >`select p.public_id as id,pv.name||' · '||d.name as district,k.question,array(select body from post_poll_options where poll_id=k.id order by position) as options from district_weekly_questions w join posts p on p.id=w.post_id and p.status='published' and p.visibility='public' join users u on u.id=p.author_user_id and u.status='active' join post_polls k on k.post_id=p.id join districts d on d.id=w.district_id join provinces pv on pv.id=d.province_id where w.week_start=date_trunc('week',now() at time zone 'Europe/Istanbul')::date ${districtId ? sql`and d.id=${districtId}` : sql``} ${postId ? sql`and p.public_id=${postId}` : sql``}${viewer ? sql`and not exists(select 1 from user_blocks where (blocker_user_id=${viewer} and blocked_user_id=u.id) or (blocked_user_id=${viewer} and blocker_user_id=u.id))` : sql``} order by pv.name,d.name`;
  }
  async current(actor: string) {
    const s = await this.locations.buildViewerScope(actor);
    return this.list(s.districtId, undefined, actor);
  }
}
