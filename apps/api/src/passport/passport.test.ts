import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';
import { PassportAchievementService } from './passport-achievement.service.js';
import { PassportRepository, type PassportCandidate } from './passport.repository.js';
import { PassportService, canReadPassport } from './passport.service.js';
import { backfillPassport, parseBackfillOptions } from './passport-backfill.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { SocialRepository } from '../social/social.repository.js';
import type { DatabaseClient } from '@sosyospark/database';

const candidate: PassportCandidate = {
  definitionId: '00000000-0000-4000-8000-000000000001',
  code: 'first_event',
  title: 'İLK ADIM',
  earnedAt: '2026-09-01T12:00:00.000Z',
  sourceType: 'event_check_in',
  sourceId: '00000000-0000-4000-8000-000000000002',
};

describe('Pasaport erişim politikası', () => {
  const base = {
    owner: false,
    visibility: 'private' as const,
    superAdmin: false,
    friends: false,
    blocked: false,
  };
  it.each([
    ['public', { visibility: 'public' as const }, true],
    ['arkadaş', { visibility: 'friends' as const, friends: true }, true],
    ['arkadaş olmayan', { visibility: 'friends' as const }, false],
    ['private', {}, false],
    ['owner private', { owner: true }, true],
    ['super admin', { superAdmin: true }, true],
    ['engellenmiş public', { visibility: 'public' as const, blocked: true }, false],
    ['engellenmiş admin', { superAdmin: true, blocked: true }, false],
  ])('%s', (_name, patch, allowed) => expect(canReadPassport({ ...base, ...patch })).toBe(allowed));
});

describe('Kazanım ve bildirim', () => {
  function setup() {
    const sync = vi.fn().mockResolvedValueOnce([candidate]).mockResolvedValue([]);
    const create = vi.fn().mockResolvedValue(true);
    const service = new PassportAchievementService(
      { sync } as unknown as PassportRepository,
      { create } as unknown as NotificationsService,
    );
    return { service, sync, create };
  }
  it('ilk kazanımı bildirir, tekrar bildirim üretmez', async () => {
    const { service, create } = setup();
    expect(await service.sync('user')).toEqual([candidate]);
    expect(await service.sync('user')).toEqual([]);
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]?.[0]).toMatchObject({
      dedupeKey: `passport:${candidate.definitionId}`,
      type: 'system_message',
    });
  });
  it('dry-run yazma yolunu ve bildirimi kullanmaz', async () => {
    const { service, sync, create } = setup();
    await service.sync('user', { dryRun: true });
    expect(sync).toHaveBeenCalledWith('user', true);
    expect(create).not.toHaveBeenCalled();
  });
  it('backfill bildirim üretmez', async () => {
    const { service, create } = setup();
    await service.sync('user', { notify: false });
    expect(create).not.toHaveBeenCalled();
  });
  it('bildirim hatası kazanımı kaybettirmez', async () => {
    const { service, create } = setup();
    create.mockRejectedValue(new Error('offline'));
    expect(await service.sync('user')).toEqual([candidate]);
  });
  it('ödül hatası ana işlemi bozmaz', async () => {
    const { service, sync } = setup();
    sync.mockReset().mockRejectedValue(new Error('offline'));
    await expect(service.syncSafely('user')).resolves.toBeUndefined();
  });
});

describe('Backfill', () => {
  it('varsayılan dry-run, açık yazma ve sınırlandırılmış batch', () => {
    expect(parseBackfillOptions([])).toEqual({ dryRun: true, batchSize: 100 });
    expect(parseBackfillOptions(['--write', '--batch-size=5'])).toEqual({
      dryRun: false,
      batchSize: 5,
    });
  });
  it.each([['--batch-size=0'], ['--batch-size=501'], ['--oops'], ['--write', '--dry-run']])(
    'geçersiz seçenekleri reddeder %s',
    (...args) => {
      expect(() => parseBackfillOptions(args)).toThrow();
    },
  );
  it('keyset sayfalarını işler ve tekrarında damga eklemez', async () => {
    const ids = ['a', 'b', 'c'];
    const repository = {
      backfillScope: vi.fn().mockResolvedValue({ count: 3, upper: 'c' }),
      userPage: vi.fn(async (after: string | null, _upper: string, size: number) =>
        ids
          .filter((id) => !after || id > after)
          .slice(0, size)
          .map((id) => ({ id })),
      ),
    };
    const awarded = new Set<string>();
    const sync = vi.fn(async (id: string) => {
      if (awarded.has(id)) return [];
      awarded.add(id);
      return [candidate];
    });
    const run = () =>
      backfillPassport(
        repository as unknown as PassportRepository,
        { sync },
        { dryRun: false, batchSize: 2 },
      );
    expect(await run()).toMatchObject({ scanned: 3, stamps: 3 });
    expect(await run()).toMatchObject({ scanned: 3, stamps: 0 });
    expect(repository.userPage).toHaveBeenCalledWith('b', 'c', 2);
  });
});

describe('Repository işlem sınırı', () => {
  it('dry-run yalnız SELECT yapar, transaction/insert yok', async () => {
    const sql = Object.assign(vi.fn().mockResolvedValue([candidate]), { begin: vi.fn() });
    const repository = new PassportRepository({ sql } as unknown as DatabaseClient);
    expect(await repository.sync('user', true)).toEqual([candidate]);
    expect(sql.begin).not.toHaveBeenCalled();
    expect(sql.mock.calls[0]?.[0].join('')).not.toMatch(/insert|update|delete/i);
  });
  it('çatışmada kazanım döndürmez; source alanlarını değiştirmez', async () => {
    const tx = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([candidate])
      .mockResolvedValueOnce([]);
    const sql = { begin: (fn: (transaction: unknown) => unknown) => fn(tx) };
    const repository = new PassportRepository({ sql } as unknown as DatabaseClient);
    expect(await repository.sync('user')).toEqual([]);
    expect(tx.mock.calls[3]?.[0].join('')).toContain(
      'on conflict (user_id, stamp_definition_id) do nothing',
    );
    expect(tx.mock.calls[3]).toContain(candidate.sourceType);
    expect(tx.mock.calls[3]).toContain(candidate.sourceId);
  });
});

describe('Veri minimizasyonu', () => {
  it('konum, kaynak, soyadı ve gizli ilerlemeyi dışarı aktarmaz', async () => {
    const repository = {
      badges: vi.fn().mockResolvedValue([]),
      attendance: vi.fn().mockResolvedValue([]),
      profile: vi.fn().mockResolvedValue({
        userId: 'target',
        username: 'ada',
        firstName: 'Ada',
        lastName: 'Gizli',
        hideLastName: true,
        avatarKey: 'secret-key',
        memberSince: new Date(),
        visibility: 'public',
        privateEvent: 'gizli etkinlik',
      }),
      stamps: vi.fn().mockResolvedValue([
        {
          ...candidate,
          description: 'Katılım',
          iconKey: 'calendar',
          category: 'participation',
          privateGroup: 'gizli grup',
        },
      ]),
    };
    const social = { relationBetween: vi.fn().mockResolvedValue({ areFriends: false }) };
    const service = new PassportService(
      repository as unknown as PassportRepository,
      social as unknown as SocialRepository,
    );
    const response = await service.get({ id: 'viewer', platformRole: 'province_admin' }, 'ada');
    expect(repository.stamps).toHaveBeenCalledWith('target', false);
    expect(response.profile.displayName).toBe('Ada');
    expect(JSON.stringify(response)).not.toMatch(
      /sourceId|sourceType|Gizli|secret-key|privateGroup|privateEvent|location/,
    );
  });
  it('yetkisiz istekte damga sorgusunu çalıştırmaz', async () => {
    const repository = {
      badges: vi.fn().mockResolvedValue([]),
      attendance: vi.fn().mockResolvedValue([]),
      profile: vi.fn().mockResolvedValue({ userId: 'target', visibility: 'private' }),
      stamps: vi.fn(),
    };
    const social = { relationBetween: vi.fn().mockResolvedValue({ areFriends: true }) };
    const service = new PassportService(
      repository as unknown as PassportRepository,
      social as unknown as SocialRepository,
    );
    await expect(
      service.get({ id: 'viewer', platformRole: 'province_admin' }, 'ada'),
    ).rejects.toThrow();
    expect(repository.stamps).not.toHaveBeenCalled();
  });
});
