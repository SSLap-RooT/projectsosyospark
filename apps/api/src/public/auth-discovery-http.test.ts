import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { OriginGuard } from '../auth/origin.guard.js';
import { DiscoveryLocationService } from '../locations/discovery-location.service.js';
import { LocationsController } from '../locations/locations.controller.js';
import { LocationsService } from '../locations/locations.service.js';
import { API_ENV } from '../tokens.js';
import { PublicController } from './public.controller.js';
import { PublicService } from './public.service.js';

const origin = 'http://127.0.0.1:3000';
const provinceId = 'd024a4f4-3af1-4d91-8278-55651b4280e3';
const discoveryEvents = vi.fn();
const resolve = vi.fn();
let app: INestApplication;

describe('anonymous auth discovery HTTP boundary', () => {
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PublicController, LocationsController],
      providers: [
        OriginGuard,
        { provide: API_ENV, useValue: { APP_ORIGIN: origin, CORS_ORIGIN: origin } },
        { provide: PublicService, useValue: { discoveryEvents } },
        { provide: LocationsService, useValue: {} },
        { provide: DiscoveryLocationService, useValue: { resolve } },
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  beforeEach(() => {
    vi.resetAllMocks();
    discoveryEvents.mockResolvedValue({ events: [], expandedToProvince: false });
    resolve.mockResolvedValue({ province: null, district: null });
  });
  afterAll(async () => {
    await app.close();
  });

  it('allows anonymous reads, validates location IDs and disables caching', async () => {
    await request(app.getHttpServer()).get('/public/discovery/events').expect(400);
    await request(app.getHttpServer())
      .get('/public/discovery/events?provinceId=invalid')
      .expect(400);
    expect(discoveryEvents).not.toHaveBeenCalled();
    const response = await request(app.getHttpServer())
      .get(`/public/discovery/events?provinceId=${provinceId}`)
      .expect(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toEqual({ events: [], expandedToProvince: false });
    expect(discoveryEvents).toHaveBeenCalledWith({ provinceId });
  });

  it('strips personal or internal fields from the public response', async () => {
    discoveryEvents.mockResolvedValue({
      events: [
        {
          slug: 'city-walk',
          title: 'City walk',
          startsAt: '2030-01-01T10:00:00Z',
          districtName: null,
          venueName: null,
          coverUrl: null,
          contactPhone: 'private',
          participants: ['private'],
          coverKey: 'internal',
        },
      ],
      expandedToProvince: false,
    });
    const response = await request(app.getHttpServer())
      .get(`/public/discovery/events?provinceId=${provinceId}`)
      .expect(200);
    expect(Object.keys(response.body.events[0]).sort()).toEqual(
      ['slug', 'title', 'startsAt', 'districtName', 'venueName', 'coverUrl'].sort(),
    );
  });

  it('rejects foreign or missing origins before resolving coordinates', async () => {
    const body = { latitude: 40.985, longitude: 29.035 };
    await request(app.getHttpServer()).post('/locations/discovery/resolve').send(body).expect(403);
    await request(app.getHttpServer())
      .post('/locations/discovery/resolve')
      .set('Origin', 'https://untrusted.example')
      .send(body)
      .expect(403);
    expect(resolve).not.toHaveBeenCalled();
  });

  it('validates coordinate bounds and returns an anonymous no-store suggestion', async () => {
    await request(app.getHttpServer())
      .post('/locations/discovery/resolve')
      .set('Origin', origin)
      .send({ latitude: 91, longitude: 29 })
      .expect(400);
    await request(app.getHttpServer())
      .post('/locations/discovery/resolve')
      .set('Origin', origin)
      .send({ latitude: '40.985', longitude: 29 })
      .expect(400);
    expect(resolve).not.toHaveBeenCalled();
    const response = await request(app.getHttpServer())
      .post('/locations/discovery/resolve')
      .set('Origin', origin)
      .send({ latitude: 40.985, longitude: 29.035 })
      .expect(201);
    expect(response.headers['cache-control']).toContain('no-store');
    expect(response.body).toEqual({ province: null, district: null });
    expect(resolve).toHaveBeenCalledWith(40.985, 29.035);
  });
});
