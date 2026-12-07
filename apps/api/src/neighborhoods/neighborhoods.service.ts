import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import type { DatabaseClient, TransactionSql } from '@sosyospark/database';
import type {
  NeighborhoodDraft,
  NeighborhoodPost,
  NeighborhoodPlace,
  NeighborhoodRequest,
  NeighborhoodReply,
  NeighborhoodCategory,
} from '@sosyospark/contracts';
import { DATABASE_CLIENT } from '../tokens.js';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { LocationsService } from '../locations/locations.service.js';
import { ModerationService } from '../moderation/moderation.service.js';
import { RateLimitService } from '../auth/rate-limit.service.js';

@Injectable()
export class NeighborhoodsService {
  constructor(
    @Inject(DATABASE_CLIENT) private readonly db: DatabaseClient,
    @Inject(LocationsService) private readonly locations: LocationsService,
    @Inject(ModerationService) private readonly moderation: ModerationService,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
  ) {}
  private async context(tx: TransactionSql, user: string, lock = false) {
    if (lock)
      await tx`select id from user_locations where user_id=${user} and is_active for update`;
    const [r] = await tx<
      { code: number; district: string; current: NeighborhoodPlace | null; eligible: boolean }[]
    >`select d.code,p.name || ' · ' || d.name as district,
 case when n.id is not null then json_build_object('id',n.id,'name',n.name,'town',n.town) end as current,
 coalesce(n.district_code=d.code,false) as eligible from user_locations l join districts d on d.id=l.district_id join provinces p on p.id=d.province_id left join neighborhood_members m on m.user_id=l.user_id left join neighborhoods n on n.id=m.neighborhood_id where l.user_id=${user} and l.is_active`;
    if (!r) throw new ConflictException('LOCATION_REQUIRED');
    return r;
  }
  async settings(user: string) {
    return this.db.sql.begin(async (tx) => {
      const r = await this.context(tx, user);
      const [change] =
        await tx`select c.status,n.name from neighborhood_changes c join neighborhoods n on n.id=c.new_id where c.user_id=${user} order by c.created_at desc limit 1`;
      return {
        ...r,
        pending: change?.status === 'pending' ? change.name : null,
        lastDecision: change?.status ?? null,
      };
    });
  }
  async choices(user: string) {
    return this.db.sql.begin(async (tx) => {
      const ctx = await this.context(tx, user);
      return tx<
        NeighborhoodPlace[]
      >`select id,name,town from neighborhoods where district_code=${ctx.code} order by name,town,id`;
    });
  }
  async select(user: string, id: number, reason?: string) {
    return this.db.sql.begin(async (tx) => {
      const ctx = await this.context(tx, user, true);
      const [n] =
        await tx`select id from neighborhoods where id=${id} and district_code=${ctx.code}`;
      if (!n) throw new BadRequestException('INVALID_NEIGHBORHOOD');
      if (!ctx.current) {
        if (reason) throw new ConflictException();
        await tx`insert into neighborhood_members values(${user},${id})`;
      } else {
        if (!reason || ctx.current.id === id) throw new ConflictException('APPROVAL_REQUIRED');
        const pending =
          await tx`insert into neighborhood_changes(user_id,old_id,new_id,reason) values(${user},${ctx.current.id},${id},${reason}) on conflict (user_id) where status='pending' do nothing returning id`;
        if (!pending.length) throw new ConflictException('REQUEST_PENDING');
      }
      return { ok: true };
    });
  }
  private async access(tx: TransactionSql, user: string, id?: string, lock = false) {
    const ctx = await this.context(tx, user, lock);
    if (!ctx.current || !ctx.eligible) throw new ForbiddenException('NEIGHBORHOOD_REQUIRED');
    if (id) {
      const [p] =
        await tx`select p.category,p.details from neighborhood_posts p join users u on u.id=p.author_id and u.status='active' where p.id=${id} and p.neighborhood_id=${ctx.current.id} and ${this.visible(tx, user)}`;
      if (!p) throw new NotFoundException();
      return { id: ctx.current.id, post: p };
    }
    return { id: ctx.current.id, post: null };
  }
  private visible(tx: TransactionSql, user: string) {
    return tx`not exists(select 1 from user_blocks b where (b.blocker_user_id=${user} and b.blocked_user_id=u.id) or (b.blocked_user_id=${user} and b.blocker_user_id=u.id))`;
  }
  async feed(user: string, category?: NeighborhoodCategory, cursor?: string, limit = 20) {
    return this.db.sql.begin(async (tx) => {
      const h = await this.access(tx, user);
      return tx<
        NeighborhoodPost[]
      >`select p.id,p.category,p.title,p.body,p.details,p.created_at as created,up.username,concat_ws(' ',up.first_name,case when not up.hide_last_name then up.last_name end) as name,
 (select count(*)::int from neighborhood_replies r join users u on u.id=r.author_id and u.status='active' where r.post_id=p.id and ${this.visible(tx, user)}) as replies,
 array(select count(r.user_id)::int from generate_series(0,3) idx left join neighborhood_responses r on r.post_id=p.id and r.choice=idx group by idx order by idx) as counts,
 (select choice from neighborhood_responses where post_id=p.id and user_id=${user}) as choice
 from neighborhood_posts p join users u on u.id=p.author_id and u.status='active' join user_profiles up on up.user_id=u.id where p.neighborhood_id=${h.id} and ${this.visible(tx, user)}
 ${category ? tx`and p.category=${category}` : tx``} ${cursor ? tx`and (p.created_at,p.id)<(select created_at,id from neighborhood_posts where id=${cursor} and neighborhood_id=${h.id})` : tx``} order by p.created_at desc,p.id desc limit ${limit}`;
    });
  }
  async create(user: string, p: NeighborhoodDraft) {
    await this.moderation.assertMutationAllowed(user, 'posting');
    await this.limits.assertUserAction(user, 'neighborhood.post', 30, 3600);
    return this.db.sql.begin(async (tx) => {
      const h = await this.access(tx, user, undefined, true);
      const [row] =
        await tx`insert into neighborhood_posts(neighborhood_id,author_id,category,title,body,details) values(${h.id},${user},${p.category},${p.title},${p.body},${JSON.stringify(p.details)}::jsonb) returning id`;
      return { id: row!.id };
    });
  }
  async replies(user: string, id: string, cursor?: string) {
    return this.db.sql.begin(async (tx) => {
      await this.access(tx, user, id);
      return tx<
        NeighborhoodReply[]
      >`select r.id,r.body,r.created_at as created,p.username,concat_ws(' ',p.first_name,case when not p.hide_last_name then p.last_name end) as name from neighborhood_replies r join users u on u.id=r.author_id and u.status='active' join user_profiles p on p.user_id=u.id where r.post_id=${id} and ${this.visible(tx, user)} ${cursor ? tx`and (r.created_at,r.id)<(select created_at,id from neighborhood_replies where id=${cursor} and post_id=${id})` : tx``} order by r.created_at desc,r.id desc limit 30`;
    });
  }
  async reply(user: string, id: string, body: string) {
    await this.moderation.assertMutationAllowed(user, 'commenting');
    await this.limits.assertUserAction(user, 'neighborhood.reply', 60, 3600);
    return this.db.sql.begin(async (tx) => {
      await this.access(tx, user, id, true);
      await tx`insert into neighborhood_replies(post_id,author_id,body) values(${id},${user},${body})`;
      return { ok: true };
    });
  }
  async respond(user: string, id: string, choice: number | null) {
    await this.moderation.assertMutationAllowed(user, 'posting');
    return this.db.sql.begin(async (tx) => {
      const { post } = await this.access(tx, user, id, true);
      if (!post || !['poll', 'petition', 'meet', 'help'].includes(post.category))
        throw new BadRequestException();
      if (post.category === 'poll') {
        const count = post.details.third ? 3 : 2;
        if (choice === null || choice >= count) throw new BadRequestException();
        await tx`insert into neighborhood_responses values(${id},${user},${choice}) on conflict do nothing`;
      } else if (choice === null) {
        await tx`delete from neighborhood_responses where post_id=${id} and user_id=${user}`;
      } else {
        if (choice !== 0) throw new BadRequestException();
        await tx`insert into neighborhood_responses values(${id},${user},0) on conflict do nothing`;
      }
      return { ok: true };
    });
  }
  private adminFilter(tx: TransactionSql, scope: ViewerScope) {
    if (scope.platformRole === 'super_admin') return tx`true`;
    if (scope.platformRole === 'district_admin' && scope.adminDistrictId)
      return tx`d.id=${scope.adminDistrictId}`;
    if (scope.platformRole === 'province_admin' && scope.adminProvinceId)
      return tx`d.province_id=${scope.adminProvinceId}`;
    throw new ForbiddenException();
  }
  async requests(actor: string) {
    const scope = await this.locations.buildViewerScope(actor);
    return this.db.sql.begin(async (tx) => {
      const filter = this.adminFilter(tx, scope);
      return tx<
        NeighborhoodRequest[]
      >`select c.id,p.username,concat_ws(' · ',a.name,nullif(a.town,'')) as previous,concat_ws(' · ',n.name,nullif(n.town,'')) as requested,pv.name || ' · ' || d.name as district,c.reason from neighborhood_changes c join user_profiles p on p.user_id=c.user_id join neighborhoods a on a.id=c.old_id join neighborhoods n on n.id=c.new_id join districts d on d.code=n.district_code join provinces pv on pv.id=d.province_id where c.status='pending' and ${filter} order by c.created_at`;
    });
  }
  async review(actor: string, id: string, approve: boolean) {
    const scope = await this.locations.buildViewerScope(actor);
    return this.db.sql.begin(async (tx) => {
      const filter = this.adminFilter(tx, scope);
      const [c] =
        await tx`select c.*,d.code from neighborhood_changes c join neighborhoods n on n.id=c.new_id join districts d on d.code=n.district_code where c.id=${id} and c.status='pending' and ${filter} for update of c`;
      if (!c) throw new ConflictException();
      if (approve) {
        const ctx = await this.context(tx, c.user_id, true);
        if (ctx.code !== c.code || ctx.current?.id !== c.old_id)
          throw new ConflictException('LOCATION_CHANGED');
        await tx`update neighborhood_members set neighborhood_id=${c.new_id} where user_id=${c.user_id}`;
      }
      await tx`update neighborhood_changes set status=${approve ? 'approved' : 'rejected'},reviewed_by=${actor},reviewed_at=now() where id=${id}`;
      return { ok: true };
    });
  }
}
