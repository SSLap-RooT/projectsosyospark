import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { DatabaseClient } from '@sosyospark/database';
import { PassportRepository } from './passport.repository.js';
import { PassportShareService } from './passport-share.service.js';
import type { ObjectStorageService } from '../posts/object-storage.service.js';
import { PassportController } from './passport.controller.js';
import { PassportShareController } from './passport-share.controller.js';
import { SessionGuard } from '../auth/session.guard.js';

function setup() {
  let id: string | null = null;
  const userId = randomUUID();
  const repository = {
    setShare: vi.fn(async (_user: string, enabled: boolean) => {
      id = enabled ? (id ?? randomUUID()) : null;
      return { enabled, shareId: id };
    }),
    sharedProfile: vi.fn(async (value: string) =>
      value === id
        ? {
            userId,
            displayName: 'Ada',
            avatarKey: 'private/key',
            memberSince: new Date(),
            email: 'secret@example.test',
            birthDate: '1990-01-01',
            role: 'admin',
          }
        : undefined,
    ),
    badges: vi.fn().mockResolvedValue([
      {
        slug: 'social',
        title: 'Sosyal',
        earnedAt: new Date(),
        iconKey: 'private/badge',
        reason: { internal: true },
      },
    ]),
    attendance: vi.fn().mockResolvedValue([
      {
        title: 'Gizli etkinlik',
        startsAt: new Date(),
        verifiedAt: new Date(),
        venueName: 'Gizli adres',
        province: 'İstanbul',
        district: 'Gizli ilçe',
        shareDetails: false,
      },
    ]),
  };
  const storage = {
    getObject: vi.fn().mockResolvedValue({ file: 'file', contentType: 'image/png' }),
  };
  const service = new PassportShareService(
    repository as unknown as PassportRepository,
    storage as unknown as ObjectStorageService,
  );
  return { service, repository, storage, userId };
}
describe('Anonim paylaşım güvenliği', () => {
  it('authenticated controller oturum gerektirir, anonim controller ayrı kalır', () => {
    expect(Reflect.getMetadata('__guards__', PassportController)).toContain(SessionGuard);
    expect(Reflect.getMetadata('__guards__', PassportShareController)).toBeUndefined();
  });
  it('varsayılan kapalı; enable, revoke ve rotation', async () => {
    const { service, userId } = setup();
    await expect(service.get(userId)).rejects.toMatchObject({ status: 404 });
    const first = await service.setShare(userId, true);
    expect(first.shareId).not.toBe(userId);
    expect(first.shareId).toMatch(/^[0-9a-f-]{14}4[0-9a-f-]{21}$/);
    expect((await service.get(first.shareId!)).profile.displayName).toBe('Ada');
    await service.setShare(userId, false);
    await expect(service.get(first.shareId!)).rejects.toMatchObject({ status: 404 });
    await expect(service.media(first.shareId!)).rejects.toMatchObject({ status: 404 });
    expect((await service.setShare(userId, true)).shareId).not.toBe(first.shareId);
  });
  it.each(['ada', 'invalid', randomUUID()])(
    'geçersiz veya paylaşılmayan %s tek tip 404; içerik sorgusu yok',
    async (id) => {
      const { service, repository } = setup();
      await expect(service.get(id)).rejects.toMatchObject({ status: 404 });
      expect(repository.badges).not.toHaveBeenCalled();
      expect(repository.attendance).not.toHaveBeenCalled();
    },
  );
  it('public DTO ve medya URLleri PII/internal alanları sızdırmaz', async () => {
    const { service, userId } = setup();
    const { shareId } = await service.setShare(userId, true);
    const data = await service.get(shareId!);
    expect(JSON.stringify(data)).not.toMatch(
      /birthDate|1990|email|secret|userId|role|reason|private|Gizli|İstanbul/,
    );
    expect(JSON.stringify(data)).not.toContain(userId);
    expect(Object.keys(data.profile).sort()).toEqual(['avatarUrl', 'displayName', 'memberSince']);
    expect(data.attendance[0]?.title).toBe('Doğrulanmış etkinlik katılımı');
  });
  it('paylaşılabilir etkinlik yalnız başlık ve il içerir, adres ve ilçe yok', async () => {
    const { service, repository, userId } = setup();
    repository.attendance.mockResolvedValue([
      {
        title: 'Açık etkinlik',
        startsAt: new Date(),
        verifiedAt: new Date(),
        venueName: 'Adres',
        province: 'İstanbul',
        district: 'İlçe',
        shareDetails: true,
      },
    ]);
    const { shareId } = await service.setShare(userId, true);
    expect((await service.get(shareId!)).attendance[0]).toMatchObject({
      title: 'Açık etkinlik',
      province: 'İstanbul',
      district: null,
      venueName: null,
    });
  });
  it('repository CSPRNG UUIDv4 üretir ve visibility değerine dokunmaz', async () => {
    const sql = vi.fn().mockResolvedValue([{ enabled: true, shareId: randomUUID() }]);
    const repository = new PassportRepository({ sql } as unknown as DatabaseClient);
    await repository.setShare(randomUUID(), true);
    await repository.setShare(randomUUID(), true);
    const generated = sql.mock.calls.map((call) =>
      call.find((value: unknown) => typeof value === 'string' && /^[0-9a-f]{8}-/.test(value)),
    );
    expect(new Set(generated).size).toBe(2);
    expect(generated[0]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(sql.mock.calls[0]![0].join('')).not.toContain('passport_visibility');
    await repository.sharedProfile(randomUUID());
    expect(sql.mock.calls[2]![0].join('')).toContain('passport_share_enabled = true');
  });
  it('son 12 gerçek rozet ve tüm doğrulanmış attendance sorgusu', async () => {
    const sql = vi.fn().mockResolvedValue([]);
    const repository = new PassportRepository({ sql } as unknown as DatabaseClient);
    await repository.badges(randomUUID());
    await repository.attendance(randomUUID());
    expect(sql.mock.calls[0]![0].join('')).toMatch(
      /user_badges[\s\S]*badge_definitions[\s\S]*earned_at desc[\s\S]*limit 12/,
    );
    const attendance = sql.mock.calls[1]![0].join('');
    expect(attendance).toContain("ep.status = 'checked_in'");
    expect(attendance).toContain("ci.attendance_level = 'verified'");
    expect(attendance).toContain('ci.verified_at is not null');
    expect(attendance).not.toMatch(/limit /i);
  });
});
