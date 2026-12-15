import {
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ApiEnv } from '@sosyospark/config';
import { createHmac, randomInt } from 'node:crypto';
import { API_ENV } from '../tokens.js';
import { RateLimitService } from './rate-limit.service.js';
import { PasswordResetMailer } from './password-reset-mailer.service.js';
import { rateLimited } from './auth.errors.js';
import type { AuthenticatedRequest } from './session.guard.js';
import { readSessionToken } from './cookie.js';

export const isManager = (role: string) =>
  ['super_admin', 'province_admin', 'district_admin'].includes(role);
export function managedRoute(template: string) {
  const parts = template
    .toLowerCase()
    .replace(/^\/api\/v1\//, '/')
    .split('/')
    .filter(Boolean);
  return (
    parts.includes('admin') ||
    (parts[0] === 'news' &&
      (['review', 'reporters'].includes(parts[1] ?? '') || parts[2] === 'decision'))
  );
}
// Compare, count failed attempts, consume and authorize in one Redis operation.
export const VERIFY = `
local stored=redis.call('GET',KEYS[1])
if not stored then return 0 end
if stored~=ARGV[1] then
 local n=redis.call('INCR',KEYS[2])
 if n==1 then redis.call('EXPIRE',KEYS[2],300) end
 if n>=5 then redis.call('DEL',KEYS[1],KEYS[2]); return -1 end
 return 0
end
redis.call('DEL',KEYS[1],KEYS[2])
redis.call('SET',KEYS[3],'1','EX',28800)
return 1`;
@Injectable()
export class AdminEmailService {
  constructor(
    @Inject(API_ENV) private readonly env: ApiEnv,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
    @Inject(PasswordResetMailer) private readonly mailer: PasswordResetMailer,
  ) {}
  private digest(parts: string[]) {
    return createHmac('sha256', this.env.SESSION_SECRET)
      .update(JSON.stringify(parts))
      .digest('hex');
  }
  private context(req: AuthenticatedRequest) {
    const user = req.auth?.user;
    const token = readSessionToken(
      req.cookies as Record<string, string>,
      this.env.SESSION_COOKIE_SECURE,
    );
    if (!user?.emailVerified || !user.email || !isManager(user.platformRole) || !token)
      throw new ForbiddenException();
    const id = this.digest(['admin-mail-v1', token, user.id, user.platformRole, user.email]);
    return { key: 'admin:mail:' + id, email: user.email, userId: user.id };
  }
  async verified(req: AuthenticatedRequest) {
    const { key } = this.context(req);
    const redis = await this.limits.securityStore();
    return (await redis.get(key + ':ok')) === '1';
  }
  async send(req: AuthenticatedRequest) {
    const { key, email, userId } = this.context(req);
    const redis = await this.limits.securityStore();
    if (!(await redis.set(key + ':cooldown', '1', 'EX', 60, 'NX'))) throw rateLimited();
    await this.limits.assertUserAction(userId, 'admin-email-send', 5, 900);
    const code = String(randomInt(100000, 1000000));
    const value = this.digest(['code', key, code]);
    const delivered = await this.mailer.sendAdminCode(email, code);
    if (!delivered) throw new ServiceUnavailableException();
    const result = await redis
      .multi()
      .set(key + ':challenge', value, 'EX', 300)
      .del(key + ':attempts')
      .exec();
    if (!result || result.some(([err]) => err)) throw new ServiceUnavailableException();
  }
  async verify(req: AuthenticatedRequest, code: unknown) {
    const { key, userId } = this.context(req);
    await this.limits.assertUserAction(userId, 'admin-email-verify', 15, 900);
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) throw new ForbiddenException();
    const redis = await this.limits.securityStore();
    const result = await redis.eval(
      VERIFY,
      3,
      key + ':challenge',
      key + ':attempts',
      key + ':ok',
      this.digest(['code', key, code]),
    );
    if (result === -1) throw rateLimited();
    if (result !== 1) throw new ForbiddenException();
  }
}
