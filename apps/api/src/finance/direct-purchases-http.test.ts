import 'reflect-metadata';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import type { INestApplication, ExecutionContext } from '@nestjs/common';
import request from 'supertest';
import { FinanceModule } from './finance.module.js';
import { FinanceService } from './finance.service.js';
import { DirectPurchasesService } from './direct-purchases.service.js';
import {
  DirectPurchasesController,
  ParticipationRightsController,
} from './direct-purchases.controller.js';
import { SessionGuard } from '../auth/session.guard.js';
import { OriginGuard } from '../auth/origin.guard.js';
import { SafeHttpExceptionFilter } from '../common/http-exception.filter.js';

const profile = '12345678-1234-4234-8234-123456789012';
const create = vi.fn(async () => ({
  publicId: profile,
  redirectUrl: 'https://sandbox-cpp.iyzipay.com/pay/test',
  amountKurus: '30000',
}));
const account = vi.fn(async () => ({
  account: { organizationProfilePublicId: profile, availableCredits: 3, reservedCredits: 1 },
  movements: [],
}));
let app: INestApplication;

beforeAll(async () => {
  const module = await Test.createTestingModule({
    controllers: [DirectPurchasesController, ParticipationRightsController],
    providers: [
      { provide: FinanceService, useValue: { createDirectPurchase: create } },
      { provide: DirectPurchasesService, useValue: { account } },
    ],
  })
    .overrideGuard(SessionGuard)
    .useValue({
      canActivate(ctx: ExecutionContext) {
        const req = ctx.switchToHttp().getRequest();
        if (req.headers['x-test-auth'] !== 'allowed') return false;
        req.auth = { user: { id: profile } };
        return true;
      },
    })
    .overrideGuard(OriginGuard)
    .useValue(
      new OriginGuard({ APP_ORIGIN: 'http://localhost', CORS_ORIGIN: 'http://localhost' } as never),
    )
    .compile();
  app = module.createNestApplication();
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new SafeHttpExceptionFilter());
  await app.init();
});
afterAll(async () => app.close());

describe('Direct purchase HTTP boundaries', () => {
  it('does not register either legacy wallet controller', async () => {
    const controllers = Reflect.getMetadata('controllers', FinanceModule) as { name: string }[];
    expect(controllers.map((c) => c.name)).not.toContain('WalletController');
    expect(controllers.map((c) => c.name)).not.toContain('OrganizationWalletController');
    for (const path of ['/api/v1/wallet', '/api/v1/organizations/' + profile + '/wallet']) {
      expect((await request(app.getHttpServer()).get(path)).status).toBe(404);
    }
    expect(
      (await request(app.getHttpServer()).post('/api/v1/wallet/payment-intents').send({})).status,
    ).toBe(404);
  });
  it('requires authentication and same-origin requests', async () => {
    expect(
      (
        await request(app.getHttpServer()).get(
          `/api/v1/organizations/${profile}/participation-rights`,
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app.getHttpServer())
          .post('/api/v1/purchases')
          .set('x-test-auth', 'allowed')
          .set('Origin', 'https://other.example')
          .send({})
      ).status,
    ).toBe(403);
  });
  it('returns no-store business rights, rejects client prices and creates a package purchase', async () => {
    const response = await request(app.getHttpServer())
      .get(`/api/v1/organizations/${profile}/participation-rights`)
      .set('x-test-auth', 'allowed');
    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.account).toEqual({
      organizationProfilePublicId: profile,
      availableCredits: 3,
      reservedCredits: 1,
    });
    const input = {
      purpose: 'participation_purchase',
      organizationProfilePublicId: profile,
      quantity: 3,
      idempotencyKey: 'test-request',
      iyzicoBuyer: {
        identityNumber: '11111111111',
        gsmNumber: '+905551112233',
        registrationAddress: 'Test billing address',
      },
    };
    expect(
      (
        await request(app.getHttpServer())
          .post('/api/v1/purchases')
          .set('x-test-auth', 'allowed')
          .set('Origin', 'http://localhost')
          .send({ ...input, amountKurus: '1' })
      ).status,
    ).toBe(400);
    const result = await request(app.getHttpServer())
      .post('/api/v1/purchases')
      .set('x-test-auth', 'allowed')
      .set('Origin', 'http://localhost')
      .send(input);
    expect(result.status).toBe(201);
    expect(result.headers['cache-control']).toBe('no-store');
    expect(create).toHaveBeenCalledOnce();
  });
  it('maps only known rights database errors to canonical safe responses', () => {
    const json = vi.fn();
    const setHeader = vi.fn();
    const status = vi.fn(() => ({ json }));
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status, setHeader }),
        getRequest: () => ({ header: () => 'test-request' }),
      }),
    };
    new SafeHttpExceptionFilter().catch(
      new Error('INSUFFICIENT_PARTICIPATION_CREDITS'),
      host as never,
    );
    expect(status).toHaveBeenCalledWith(409);
    expect(setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'INSUFFICIENT_PARTICIPATION_CREDITS',
        message: 'Bu ihaleye katılmak için yeterli Katılım Hakkınız yok.',
      }),
    );
  });
});
