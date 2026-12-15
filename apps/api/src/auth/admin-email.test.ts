import { describe, expect, it } from 'vitest';
import { isManager, managedRoute } from './admin-email.service.js';
import { classify } from '../logging/security-events.js';
describe('yönetim sınırları', () => {
  it('tüm platform rollerini ve iç içe yönetim yollarını korur', () => {
    for (const role of ['super_admin', 'district_admin', 'province_admin'])
      expect(isManager(role)).toBe(true);
    expect(isManager('standard_user')).toBe(false);
    for (const path of [
      '/api/v1/admin/users',
      '/api/v1/mobile/admin/android-version',
      '/api/v1/support/admin/tickets',
      '/api/v1/news/:publicId/decision',
      '/api/v1/news/reporters',
      '/api/v1/news/review',
    ])
      expect(managedRoute(path)).toBe(true);
    for (const path of [
      '/api/v1/auth/login',
      '/api/v1/auth/panel-verification',
      '/api/v1/groups/:publicId',
    ])
      expect(managedRoute(path)).toBe(false);
  });
  it('yalnız sabit kategoriler döndürür', () => {
    expect(classify('/api/v1/mobile/login', 401, 'curl/8')).toEqual({
      kind: 'login',
      bot: true,
      area: 'mobile',
    });
    expect(classify('/api/v1/auth/login', 429, '')).toMatchObject({ kind: 'rate' });
    expect(classify('/api/v1/admin/users/private-id', 403, '')).toMatchObject({ kind: 'denied' });
    expect(classify('/api/v1/.env', 404, '')).toMatchObject({ kind: 'scan' });
    expect(classify('/api/v1/auth/panel-verification/confirm', 403, '')).toMatchObject({
      kind: 'invalid',
    });
    expect(classify('/api/v1/public/private-code', 200, 'testbot/1 private-data')).toEqual({
      kind: 'bot',
      bot: true,
      area: 'site',
    });
    expect(classify('/api/v1/public/news', 200, 'Mozilla')).toBeNull();
  });
});
