import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Test } from '@nestjs/testing';
import { UnauthorizedException, type INestApplication } from '@nestjs/common';
import { createDatabaseClient, type DatabaseClient } from '@sosyospark/database';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { SessionService } from '../auth/session.service.js';
import { SafeHttpExceptionFilter } from '../common/http-exception.filter.js';
import type { ObjectStorageService } from '../posts/object-storage.service.js';
import { SocialRepository } from '../social/social.repository.js';
import { API_ENV } from '../tokens.js';
import { PassportController } from './passport.controller.js';
import { PassportRepository } from './passport.repository.js';
import { PassportService } from './passport.service.js';
import { PassportShareController } from './passport-share.controller.js';
import { PassportShareService } from './passport-share.service.js';

// Ortam URL'si kabul edilmez; yalnız açıkça seçilmiş disposable Unix socket kullanılır.
describe.skipIf(process.env.PASSPORT_DISPOSABLE_TEST !== 'YES')(
  'Passport migration uyumluluğu',
  () => {
    let database: DatabaseClient;
    let admin: DatabaseClient;
    let app: INestApplication;
    const databaseName = `passport_compat_${randomUUID().replaceAll('-', '')}`;
    const owner = { id: randomUUID(), username: 'compat_owner', platformRole: 'standard_user' };
    const cookie = 'sosyospark_session=compat-owner-session';
    const folder = new URL('../../../../packages/database/drizzle/', import.meta.url);

    async function migrate(tag: string) {
      const migration = await readFile(new URL(`${tag}.sql`, folder), 'utf8');
      for (const statement of migration.split('--> statement-breakpoint')) {
        if (statement.trim()) await database.sql.unsafe(statement);
      }
    }

    beforeAll(async () => {
      process.env.PGHOST = '/tmp/sosyospark-passport-validation/socket';
      process.env.PGPORT = '55486';
      process.env.PGUSER = 'sosyospark';
      admin = createDatabaseClient({ connectionString: 'postgresql:///passport_test', max: 1 });
      const [identity] =
        await admin.sql`select current_database() as name, inet_server_addr() as address`;
      if (identity?.name !== 'passport_test' || identity.address !== null)
        throw new Error('İzole DB doğrulanamadı');
      await admin.sql.unsafe(`create database ${databaseName}`);
      database = createDatabaseClient({
        connectionString: `postgresql:///${databaseName}`,
        max: 4,
      });
      const journal = JSON.parse(await readFile(new URL('meta/_journal.json', folder), 'utf8')) as {
        entries: { tag: string }[];
      };
      const migrations = journal.entries.filter((entry) => Number(entry.tag.slice(0, 4)) <= 56);
      expect(migrations.at(-1)?.tag).toBe('0056_social_passport');
      for (const entry of migrations) await migrate(entry.tag);

      await database.sql`insert into users(id,email,normalized_email)
      values (${owner.id},'compat@example.test','compat@example.test')`;
      await database.sql`insert into user_profiles(user_id,username,normalized_username,first_name,last_name,birth_date)
      values (${owner.id},${owner.username},${owner.username},'Ada','Uyum','1990-01-01')`;
      const [province] = await database.sql`insert into provinces(code,name,slug)
      values ('99','Test','compat-test') returning id`;
      const [category] = await database.sql`select id from event_categories limit 1`;
      const [event] =
        await database.sql`insert into events(slug,title,description,category_id,organizer_type,organizer_user_id,province_id,scope,status,capacity,starts_at,ends_at,registration_deadline)
      values ('compat-event','Uyumluluk etkinliği','Test',${category!.id},'user',${owner.id},${province!.id},'province','published',20,
        now()-interval '2 hours',now()-interval '1 hour',now()-interval '3 hours') returning id`;
      const [participation] =
        await database.sql`insert into event_participations(event_id,user_id,status)
      values (${event!.id},${owner.id},'checked_in') returning id`;
      await database.sql`insert into event_check_ins(event_id,participation_id,checked_in_by_user_id,attendance_level,verification_source,verified_at)
      values (${event!.id},${participation!.id},${owner.id},'verified','organizer',now())`;
      const [badge] =
        await database.sql`insert into badge_definitions(slug,category,name_tr,name_en,name_de,description_tr,description_en,description_de)
      values ('compat-badge','event','Uyumluluk rozeti','Badge','Badge','Test','Test','Test') returning id`;
      await database.sql`insert into user_badges(user_id,badge_id,earned_at,source)
      values (${owner.id},${badge!.id},now(),'test')`;
      const repository = new PassportRepository(database);
      await repository.sync(owner.id);
      const module = await Test.createTestingModule({
        controllers: [PassportController, PassportShareController],
        providers: [
          {
            provide: PassportService,
            useValue: new PassportService(repository, new SocialRepository(database)),
          },
          {
            provide: PassportShareService,
            useValue: new PassportShareService(repository, {} as ObjectStorageService),
          },
          {
            provide: API_ENV,
            useValue: {
              SESSION_COOKIE_SECURE: false,
              APP_ORIGIN: 'http://passport.test',
              CORS_ORIGIN: 'http://passport.test',
            },
          },
          {
            provide: SessionService,
            useValue: {
              resolveSession: async (token: string) => {
                if (token !== 'compat-owner-session') throw new UnauthorizedException();
                return {
                  sessionId: 'compat-test',
                  user: { ...owner, profile: { username: owner.username } },
                };
              },
            },
          },
        ],
      }).compile();
      app = module.createNestApplication();
      app.use(cookieParser());
      app.useGlobalFilters(new SafeHttpExceptionFilter());
      app.setGlobalPrefix('api/v1');
      await app.init();
    });

    afterAll(async () => {
      await app?.close();
      await database?.close();
      if (database) await admin.sql.unsafe(`drop database ${databaseName}`);
      await admin?.close();
    });

    function updateShare(enabled: boolean) {
      return request(app.getHttpServer())
        .patch('/api/v1/passport/me/share')
        .set('Cookie', cookie)
        .set('Origin', 'http://passport.test')
        .send({ enabled });
    }

    it('new_api_passport_read_works_on_pre_0057_schema', async () => {
      const columns = await database.sql`select column_name from information_schema.columns
      where table_schema='public' and table_name='user_profiles' and column_name like 'passport_share_%'`;
      expect(columns).toHaveLength(0);
      const http = request(app.getHttpServer());
      await http.get('/api/v1/passport/me').expect(401);
      for (const path of ['/api/v1/passport/me', `/api/v1/passport/users/${owner.username}`]) {
        const response = await http.get(path).set('Cookie', cookie).expect(200);
        expect(response.body.share).toEqual({ enabled: false, shareId: null });
        expect(response.body.profile).toMatchObject({
          userId: owner.id,
          displayName: 'Ada Uyum',
          birthDate: '1990-01-01',
        });
        expect(Number.isNaN(Date.parse(response.body.profile.memberSince))).toBe(false);
        expect(response.body.isOwner).toBe(true);
        expect(response.body.stamps).toHaveLength(3);
        expect(response.body.stats.earnedStampCount).toBe(1);
        expect(response.body.badges[0].title).toBe('Uyumluluk rozeti');
        expect(response.body.attendance[0].title).toBe('Uyumluluk etkinliği');
      }
    });

    it('pre_0057_share_enable_disable_returns_controlled_unavailable', async () => {
      for (const enabled of [true, false]) {
        const response = await updateShare(enabled).expect(503);
        expect(response.body.code).toBe('PASSPORT_SHARE_UNAVAILABLE');
        expect(response.body.message).toBe('Pasaport paylaşımı şu anda kullanılamıyor.');
        expect(JSON.stringify(response.body)).not.toMatch(
          /42703|column|postgres|passport_share_enabled|passport_share_id/i,
        );
      }
      const response = await request(app.getHttpServer())
        .get('/api/v1/passport/me')
        .set('Cookie', cookie)
        .expect(200);
      expect(response.body.share).toEqual({ enabled: false, shareId: null });
    });

    it('post_0057_passport_read_share_enable_anonymous_disable_and_rotation', async () => {
      await migrate('0057_passport_anonymous_share');
      const http = request(app.getHttpServer());
      const own = () => http.get('/api/v1/passport/me').set('Cookie', cookie).expect(200);
      expect((await own()).body.share).toEqual({ enabled: false, shareId: null });
      const first = await updateShare(true).expect(200);
      expect(first.body.enabled).toBe(true);
      expect(first.body.shareId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
      expect((await own()).body.share).toEqual(first.body);
      expect((await updateShare(true).expect(200)).body).toEqual(first.body);
      const path = `/api/v1/passport/share/${first.body.shareId}`;
      expect((await http.get(path).expect(200)).body.profile.displayName).toBe('Ada Uyum');
      expect((await updateShare(false).expect(200)).body).toEqual({
        enabled: false,
        shareId: null,
      });
      expect((await own()).body.share).toEqual({ enabled: false, shareId: null });
      await http.get(path).expect(404);
      const second = await updateShare(true).expect(200);
      expect(second.body.shareId).not.toBe(first.body.shareId);
      await http.get(path).expect(404);
      await http.get(`/api/v1/passport/share/${second.body.shareId}`).expect(200);
      expect((await own()).body.share).toEqual(second.body);
    });
  },
);
