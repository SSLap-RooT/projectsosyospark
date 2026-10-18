import { registerMember } from '../auth/test-register-member.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { StreamableFile } from '@nestjs/common';
import { execFileSync } from 'node:child_process';
import ffmpegStatic from 'ffmpeg-static';
import { MAX_ACTIVE_STORIES, memberBadgesResponseSchema } from '@sosyospark/contracts';
import { STANDARD_DAILY_STORY_LIMIT } from '../premium/premium.service.js';
import { loadApiEnv } from '@sosyospark/config';
import { seedTurkiyeLocations } from '@sosyospark/database';
import request from 'supertest';
import { createApiApp, type CreatedApi } from '../create-app.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { PasswordResetMailer } from '../auth/password-reset-mailer.service.js';

const ORIGIN = 'http://127.0.0.1:3000';
const RUN_ID = `story${Date.now().toString(36)}`;

type Agent = ReturnType<typeof request.agent>;
type SignedInUser = { agent: Agent; userId: string; username: string };

let userCounter = 0;

function nextId(prefix: string): string {
  userCounter += 1;
  return `${prefix}_${RUN_ID}_${userCounter}`.replace(/_/g, '').slice(0, 24);
}

function registerBody(prefix: string) {
  const id = nextId(prefix);
  return {
    email: `${id}@example.com`,
    password: 'ValidPass12',
    username: id,
    firstName: prefix.slice(0, 1).toUpperCase() + prefix.slice(1),
    lastName: 'Lovelace',
    birthDate: '1990-01-15',
    hideLastName: false,
    termsAccepted: true,
    privacyAccepted: true,
  };
}

function pngImage(): Buffer {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWPgEpHjEpFjgFAABk4A8YCCZIUAAAAASUVORK5CYII=',
    'base64',
  );
}

describe('API stories grouping quota and expiry', () => {
  let created: CreatedApi;
  let antalyaProvinceId: string;
  let muratpasaDistrictId: string;

  beforeAll(async () => {
    const env = loadApiEnv({
      ...process.env,
      SESSION_COOKIE_SECURE: 'false',
      PASSWORD_ARGON2_MEMORY_KIB: '4096',
      PASSWORD_ARGON2_TIME_COST: '1',
      AUTH_RATE_LIMIT_REGISTER_IP_MAX: '1000',
      AUTH_RATE_LIMIT_LOGIN_IP_MAX: '1000',
      AUTH_RATE_LIMIT_LOGIN_ACCOUNT_MAX: '1000',
      STORY_VIDEO_MAX_SECONDS: '15',
    });
    created = await createApiApp(env);
    // Real HTTP/session/DB paths, isolated in-memory objects: never write production MinIO/mail.
    const objects = new Map<string, { body: Buffer; mimeType: string }>();
    const storage = created.app.get(ObjectStorageService);
    vi.spyOn(storage, 'putObject').mockImplementation(async ({ key, body, mimeType }) => {
      objects.set(key, { body, mimeType });
    });
    vi.spyOn(storage, 'getObject').mockImplementation(async (key) => {
      const object = objects.get(key);
      if (!object) throw new Error('Missing test object');
      return { file: new StreamableFile(object.body), contentType: object.mimeType };
    });
    vi.spyOn(created.app.get(PasswordResetMailer), 'sendEmailVerification').mockResolvedValue(true);
    await created.app.init();
    await seedTurkiyeLocations(created.db);
    const rows = await created.db.sql<{ province_id: string; district_id: string }[]>`
      select p.id as province_id, d.id as district_id
      from provinces p
      join districts d on d.province_id = p.id
      where p.slug = 'antalya' and d.slug = 'muratpasa'
      limit 1
    `;
    antalyaProvinceId = rows[0]!.province_id;
    muratpasaDistrictId = rows[0]!.district_id;
    await created.db.sql`delete from stories where 1=1`;
  });

  afterAll(async () => {
    await created.app.close();
    await created.db.close();
  });

  let authIpCounter = 0;
  function nextAuthIp() {
    authIpCounter += 1;
    return `198.51.100.${(authIpCounter % 200) + 1}`;
  }

  async function signedIn(prefix: string): Promise<SignedInUser> {
    const agent = request.agent(created.app.getHttpServer());
    const body = registerBody(prefix);
    const register = await registerMember(created, agent, body, nextAuthIp());
    expect(register.status).toBe(200);
    const location = await agent
      .post('/api/v1/profile/location')
      .set('Origin', ORIGIN)
      .send({ provinceId: antalyaProvinceId, districtId: muratpasaDistrictId });
    expect(location.status).toBe(201);
    return { agent, userId: register.body.user.id as string, username: body.username };
  }

  async function createStory(user: SignedInUser, text = 'story', backdate = false) {
    const upload = await user.agent
      .post('/api/v1/stories/media')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'image/png')
      .send(pngImage());
    expect(upload.status).toBe(201);
    const response = await user.agent.post('/api/v1/stories').set('Origin', ORIGIN).send({
      mediaToken: upload.body.mediaToken,
      visibility: 'public',
      text,
    });
    // Günlük kota (standart 2/gün) aktif-limit testlerini engellemesin diye
    // dolgu hikayeleri önceki güne taşınır; expires_at korunur, hikaye aktif kalır.
    if (backdate && response.status === 201) {
      await created.db.sql`
        update stories
        set created_at = now() - interval '2 days'
        where public_id = ${response.body.story.publicId}
      `;
    }
    return response;
  }

  it('groups multiple active stories into one author ring', async () => {
    const author = await signedIn('grp');
    const first = await createStory(author, 'one', true);
    expect(first.status).toBe(201);
    const second = await createStory(author, 'two', true);
    const third = await createStory(author, 'three', true);
    const fourth = await createStory(author, 'four', true);
    expect([second.status, third.status, fourth.status]).toEqual([201, 201, 201]);

    const list = await author.agent.get('/api/v1/stories');
    expect(list.status).toBe(200);
    expect(list.body.stories).toHaveLength(4);
    expect(list.body.rings).toHaveLength(1);
    expect(list.body.rings[0].author.userId).toBe(author.userId);
    expect(list.body.rings[0].storyCount).toBe(4);
    expect(list.body.quota).toEqual({
      activeCount: 4,
      maxActive: MAX_ACTIVE_STORIES,
      dailyCount: 0,
      dailyLimit: STANDARD_DAILY_STORY_LIMIT,
    });

    const session = await author.agent.get(`/api/v1/stories/${first.body.story.publicId}`);
    expect(session.status).toBe(200);
    expect(session.body.items).toHaveLength(4);
    expect(session.body.items.map((item: { publicId: string }) => item.publicId)).toEqual(
      [first, second, third, fourth].map((response) => response.body.story.publicId),
    );
  });

  it('rejects a sixth active story and reopens quota after expiry or delete', async () => {
    const author = await signedIn('lim');
    const createdStories: { publicId: string }[] = [];
    for (let index = 0; index < MAX_ACTIVE_STORIES; index += 1) {
      const response = await createStory(author, `slot-${index}`, true);
      expect(response.status).toBe(201);
      createdStories.push(response.body.story);
    }

    const blocked = await createStory(author, 'too-many');
    expect(blocked.status).toBe(409);
    expect(blocked.body.code).toBe('STORY_LIMIT_REACHED');

    const listed = await author.agent.get('/api/v1/stories');
    expect(listed.body.quota.activeCount).toBe(5);

    const expiredId = createdStories[0]!.publicId;
    await created.db.sql`
      update stories
      set created_at = now() - interval '25 hours',
          expires_at = now() - interval '1 minute'
      where public_id = ${expiredId}
    `;

    const afterExpiry = await createStory(author, 'after-expiry');
    expect(afterExpiry.status).toBe(201);
    expect((await author.agent.get('/api/v1/stories')).body.quota.activeCount).toBe(5);

    const deleted = await author.agent
      .delete(`/api/v1/stories/${afterExpiry.body.story.publicId}`)
      .set('Origin', ORIGIN);
    expect(deleted.status).toBe(200);
    expect((await author.agent.get('/api/v1/stories')).body.quota.activeCount).toBe(4);

    const afterDelete = await createStory(author, 'after-delete');
    expect(afterDelete.status).toBe(201);
  });

  it('does not let concurrent creates exceed the active story limit', async () => {
    const author = await signedIn('con');
    for (let index = 0; index < 4; index += 1) {
      expect((await createStory(author, `pre-${index}`, true)).status).toBe(201);
    }

    const uploads = await Promise.all(
      [1, 2].map(async () => {
        const upload = await author.agent
          .post('/api/v1/stories/media')
          .set('Origin', ORIGIN)
          .set('Content-Type', 'image/png')
          .send(pngImage());
        expect(upload.status).toBe(201);
        return upload.body.mediaToken as string;
      }),
    );

    const results = await Promise.all(
      uploads.map((mediaToken) =>
        author.agent.post('/api/v1/stories').set('Origin', ORIGIN).send({
          mediaToken,
          visibility: 'public',
          text: 'race',
        }),
      ),
    );

    const createdCount = results.filter((result) => result.status === 201).length;
    const rejected = results.filter((result) => result.status === 409);
    expect(createdCount).toBe(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]?.body.code).toBe('STORY_LIMIT_REACHED');
    expect((await author.agent.get('/api/v1/stories')).body.quota.activeCount).toBe(5);
  });

  it('enforces the 50 character caption limit at the API boundary', async () => {
    const author = await signedIn('caption');
    expect((await createStory(author, 'x'.repeat(50))).status).toBe(201);
    expect((await createStory(author, 'x'.repeat(51))).status).toBe(400);
  });

  it('accepts a 15-second video story and rejects longer videos on the server', async () => {
    const author = await signedIn('video');
    const video = (seconds: number) =>
      execFileSync(
        ffmpegStatic as unknown as string,
        [
          '-hide_banner',
          '-loglevel',
          'error',
          '-f',
          'lavfi',
          '-i',
          'color=c=blue:s=32x32:r=1',
          '-t',
          String(seconds),
          '-c:v',
          'libx264',
          '-threads',
          '1',
          '-pix_fmt',
          'yuv420p',
          '-movflags',
          'frag_keyframe+empty_moov',
          '-f',
          'mp4',
          'pipe:1',
        ],
        { timeout: 10000 },
      );
    const upload = await author.agent
      .post('/api/v1/stories/media')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'video/mp4')
      .send(video(15));
    expect(upload.status).toBe(201);
    const posted = await author.agent
      .post('/api/v1/stories')
      .set('Origin', ORIGIN)
      .send({ mediaToken: upload.body.mediaToken, visibility: 'public', text: 'Video hikâyem' });
    expect(posted.status).toBe(201);
    expect(posted.body.story.media.mimeType).toBe('video/mp4');
    expect((await author.agent.get(posted.body.story.media.url)).status).toBe(200);
    const tooLong = await author.agent
      .post('/api/v1/stories/media')
      .set('Origin', ORIGIN)
      .set('Content-Type', 'video/mp4')
      .send(video(16));
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.code).toBe('MEDIA_DURATION_EXCEEDED');
  });

  it('plays archived media while retaining privacy, block, deletion and province restrictions', async () => {
    const author = await signedIn('archive');
    const viewer = await signedIn('viewer');
    const response = await createStory(author, 'Dünden kalan', true);
    const story = response.body.story;
    const storyUrl = `/api/v1/stories/${story.publicId}`;
    const archiveUrl = `/api/v1/stories/users/${author.username}/archive`;
    await created.db
      .sql`update stories set created_at=now()-interval '2 days',expires_at=now()-interval '1 day' where public_id=${story.publicId}`;
    expect(
      (await author.agent.get('/api/v1/stories')).body.stories.some(
        (s: { publicId: string }) => s.publicId === story.publicId,
      ),
    ).toBe(false);
    expect(
      (await viewer.agent.get(archiveUrl)).body.stories.map(
        (s: { publicId: string }) => s.publicId,
      ),
    ).toContain(story.publicId);
    expect((await viewer.agent.get(storyUrl)).status).toBe(200);
    const media = await viewer.agent.get(story.media.url);
    expect(media.status).toBe(200);
    // Authorized media retains the existing private browser cache (never shared/PWA cache).
    expect(media.headers['cache-control']).toContain('private');
    expect((await viewer.agent.get(storyUrl)).headers['cache-control']).toContain('no-store');
    expect((await viewer.agent.post(`${storyUrl}/like`).set('Origin', ORIGIN)).status).toBe(404);
    await created.db.sql`update stories set visibility='friends' where public_id=${story.publicId}`;
    expect((await viewer.agent.get(storyUrl)).status).toBe(404);
    expect((await viewer.agent.get(story.media.url)).status).toBe(404);
    expect((await viewer.agent.get(archiveUrl)).body.stories).toHaveLength(0);
    await created.db.sql`insert into friendships(user_low_id,user_high_id)
      values (least(${author.userId}::uuid,${viewer.userId}::uuid),greatest(${author.userId}::uuid,${viewer.userId}::uuid))`;
    expect((await viewer.agent.get(storyUrl)).status).toBe(200);
    await created.db
      .sql`insert into user_blocks(blocker_user_id,blocked_user_id) values (${author.userId},${viewer.userId})`;
    expect((await viewer.agent.get(storyUrl)).status).toBe(404);
    expect((await viewer.agent.get(story.media.url)).status).toBe(404);
    await created.db
      .sql`delete from user_blocks where blocker_user_id=${author.userId} and blocked_user_id=${viewer.userId}`;
    const [other] = await created.db
      .sql`select id from provinces where id<>${antalyaProvinceId} limit 1`;
    await created.db
      .sql`update stories set province_id=${other!.id} where public_id=${story.publicId}`;
    expect((await viewer.agent.get(storyUrl)).status).toBe(404);
    expect((await author.agent.get(storyUrl)).status).toBe(200);
    expect((await author.agent.get(archiveUrl)).body.stories).toHaveLength(1);
    await created.db.sql`update stories set deleted_at=now() where public_id=${story.publicId}`;
    expect((await author.agent.get(storyUrl)).status).toBe(404);
    expect((await author.agent.get(story.media.url)).status).toBe(404);
  });

  it('exposes the active badge catalogue with earning conditions and current ownership, not admin data', async () => {
    const user = await signedIn('badges');
    expect((await request(created.app.getHttpServer()).get('/api/v1/badges')).status).toBe(401);
    const response = await user.agent.get('/api/v1/badges');
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toContain('no-store');
    const { badges } = memberBadgesResponseSchema.parse(response.body);
    expect(badges.length).toBeGreaterThan(1);
    expect(badges.find((b) => b.requirementType === 'local_news_approved_count')).toMatchObject({
      earnedAt: null,
      requirementThreshold: 10,
    });
    expect(
      response.body.badges.every((b: Record<string, unknown>) => !('source' in b) && !('id' in b)),
    ).toBe(true);
    await created.db
      .sql`insert into local_reporters(user_id,province_id,status) values (${user.userId},${antalyaProvinceId},'active')`;
    const owned = await user.agent.get('/api/v1/badges');
    expect(
      owned.body.badges.find(
        (b: { requirementType: string }) => b.requirementType === 'local_news_approved_count',
      ).earnedAt,
    ).not.toBeNull();
    await created.db.sql`update local_reporters set status='revoked' where user_id=${user.userId}`;
    const revoked = await user.agent.get('/api/v1/badges');
    expect(
      revoked.body.badges.find(
        (b: { requirementType: string }) => b.requirementType === 'local_news_approved_count',
      ).earnedAt,
    ).toBeNull();
  });
});
