import 'reflect-metadata';
import { HttpException, StreamableFile, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionGuard } from '../auth/session.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { MediaCacheInterceptor } from '../common/media-cache.interceptor.js';
import { LocationsService } from '../locations/locations.service.js';
import { ObjectStorageService } from '../posts/object-storage.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { API_ENV } from '../tokens.js';
import { NewsController } from './news.controller.js';
import { NewsRepository } from './news.repository.js';

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const origin = 'http://127.0.0.1:3000';
const scope = { userId: id };
const repository = {
  list: vi.fn(),
  pendingCount: vi.fn(),
  submit: vi.fn(),
  detail: vi.fn(),
  mediaKey: vi.fn(),
};
const storage = { getObject: vi.fn() };
const realtime = { emit: vi.fn() };
let app: INestApplication;

describe('news HTTP protections', () => {
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [NewsController],
      providers: [
        OriginGuard,
        { provide: NewsRepository, useValue: repository },
        { provide: LocationsService, useValue: { buildViewerScope: vi.fn(async () => scope) } },
        { provide: ObjectStorageService, useValue: storage },
        { provide: RealtimeService, useValue: realtime },
        { provide: API_ENV, useValue: { APP_ORIGIN: origin, CORS_ORIGIN: origin } },
      ],
    })
      .overrideGuard(SessionGuard)
      .useValue({
        canActivate(context: {
          switchToHttp(): { getRequest(): { headers: Record<string, string>; auth?: unknown } };
        }) {
          const req = context.switchToHttp().getRequest();
          if (!req.headers['x-test-user']) throw new HttpException('Unauthorized', 401);
          req.auth = { user: { id, accountKind: req.headers['x-test-user'] } };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    app.useGlobalInterceptors(new MediaCacheInterceptor());
    await app.init();
  });
  beforeEach(() => {
    vi.resetAllMocks();
    repository.list.mockResolvedValue({ items: [], nextCursor: null });
  });
  afterAll(async () => {
    await app.close();
  });

  it('requires a session and excludes organization accounts', async () => {
    await request(app.getHttpServer()).get('/news/mine').expect(401);
    await request(app.getHttpServer()).get('/news/mine').set('x-test-user', 'business').expect(403);
    expect(repository.list).not.toHaveBeenCalled();
  });

  it('returns only a private count for the current review scope', async () => {
    repository.pendingCount.mockResolvedValue({ pending: 3 });
    const response = await request(app.getHttpServer())
      .get('/news/review/count')
      .set('x-test-user', 'member')
      .expect(200, { pending: 3 });
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(repository.pendingCount).toHaveBeenCalledWith(scope);
  });
  it('validates list queries and marks private reads no-store', async () => {
    await request(app.getHttpServer())
      .get('/news/review?status=published')
      .set('x-test-user', 'member')
      .expect(400);
    const response = await request(app.getHttpServer())
      .get('/news/review?status=pending&limit=5')
      .set('x-test-user', 'member')
      .expect(200);
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(repository.list).toHaveBeenCalledWith(scope, { status: 'pending', limit: 5 }, true);
  });

  it('rejects foreign origins and missing ownership attestation before repository writes', async () => {
    const payload = { title: 'Yerel haber', body: 'Haber metni', mediaTokens: [id] };
    await request(app.getHttpServer())
      .post('/news')
      .set('x-test-user', 'member')
      .set('Origin', 'https://untrusted.example')
      .send({ ...payload, originalMediaConfirmed: true })
      .expect(403);
    await request(app.getHttpServer())
      .post('/news')
      .set('x-test-user', 'member')
      .set('Origin', origin)
      .send({ ...payload, originalMediaConfirmed: false })
      .expect(400);
    expect(repository.submit).not.toHaveBeenCalled();
    expect(realtime.emit).not.toHaveBeenCalled();
  });

  it('authorizes media before object access and keeps draft images no-store', async () => {
    repository.mediaKey.mockRejectedValueOnce(new HttpException('Not found', 404));
    const path = `/news/${id}/media/${id}`;
    await request(app.getHttpServer()).get(path).set('x-test-user', 'member').expect(404);
    expect(storage.getObject).not.toHaveBeenCalled();
    repository.mediaKey.mockResolvedValue('isolated-fixture.webp');
    storage.getObject.mockResolvedValue({
      contentType: 'image/webp',
      file: new StreamableFile(Buffer.from('test-media')),
    });
    const response = await request(app.getHttpServer())
      .get(path)
      .set('x-test-user', 'member')
      .expect(200);
    expect(repository.mediaKey).toHaveBeenLastCalledWith(scope, id, id);
    expect(response.headers['cache-control']).toBe('private, no-store');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });
});
