import 'reflect-metadata';
import { HttpException, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { OriginGuard } from '../auth/origin.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import { RateLimitService } from '../auth/rate-limit.service.js';
import { API_ENV } from '../tokens.js';
import { SupportController } from './support.controller.js';
import { SupportService } from './support.service.js';

const origin = 'http://127.0.0.1:3000';
const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const support = {
  contact: vi.fn(),
  broadcasts: vi.fn(),
  broadcast: vi.fn(),
  tickets: vi.fn(),
  resolve: vi.fn(),
};
const limits = { assertUserAction: vi.fn() };
let app: INestApplication;

describe('support HTTP protections', () => {
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [SupportController],
      providers: [
        OriginGuard,
        { provide: API_ENV, useValue: { APP_ORIGIN: origin, CORS_ORIGIN: origin } },
        { provide: SupportService, useValue: support },
        { provide: RateLimitService, useValue: limits },
      ],
    })
      .overrideGuard(SessionGuard)
      .useValue({
        canActivate(context: {
          switchToHttp(): { getRequest(): { headers: Record<string, string>; auth?: unknown } };
        }) {
          const req = context.switchToHttp().getRequest();
          if (req.headers['x-test-user'] !== id) throw new HttpException('Unauthorized', 401);
          req.auth = { user: { id } };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  beforeEach(() => {
    vi.clearAllMocks();
    limits.assertUserAction.mockResolvedValue(undefined);
    support.contact.mockResolvedValue({ publicId: id });
    support.broadcasts.mockResolvedValue({ broadcasts: [], audienceCount: 2 });
  });
  afterAll(async () => {
    await app.close();
  });

  it('requires a session and a trusted origin', async () => {
    await request(app.getHttpServer()).post('/support/contact').send({}).expect(401);
    await request(app.getHttpServer())
      .post('/support/contact')
      .set('x-test-user', id)
      .set('Origin', 'https://untrusted.example')
      .send({})
      .expect(403);
    expect(support.contact).not.toHaveBeenCalled();
  });
  it('validates contact input, rate limits submissions and disables caching', async () => {
    const body = {
      topic: 'support',
      email: 'member@example.test',
      subject: 'Help request',
      body: 'Please help with my account.',
    };
    await request(app.getHttpServer())
      .post('/support/contact')
      .set('x-test-user', id)
      .set('Origin', origin)
      .send({ ...body, email: 'invalid' })
      .expect(400);
    const result = await request(app.getHttpServer())
      .post('/support/contact')
      .set('x-test-user', id)
      .set('Origin', origin)
      .send(body)
      .expect(201);
    expect(result.headers['cache-control']).toBe('no-store');
    expect(limits.assertUserAction).toHaveBeenCalledWith(id, 'contact', 5, 3600);
    limits.assertUserAction.mockRejectedValueOnce(new HttpException('Rate limited', 429));
    await request(app.getHttpServer())
      .post('/support/contact')
      .set('x-test-user', id)
      .set('Origin', origin)
      .send(body)
      .expect(429);
    expect(support.contact).toHaveBeenCalledTimes(1);
  });
  it('requires broadcast confirmation and preserves no-store on admin reads', async () => {
    await request(app.getHttpServer())
      .post('/support/admin/broadcasts')
      .set('x-test-user', id)
      .set('Origin', origin)
      .send({ subject: 'Notice', body: 'Hello everyone', idempotencyKey: id, confirmed: false })
      .expect(400);
    expect(support.broadcast).not.toHaveBeenCalled();
    const response = await request(app.getHttpServer())
      .get('/support/admin/broadcasts')
      .set('x-test-user', id)
      .expect(200);
    expect(response.headers['cache-control']).toBe('no-store');
  });
});
