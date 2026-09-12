import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

export function generatePasswordChangeCode(): string {
  return randomInt(100_000, 1_000_000).toString();
}

export function digestPasswordChangeCode(code: string, secret: string): string {
  return createHmac('sha256', secret).update(code, 'utf8').digest('hex');
}

export function passwordChangeCodeMatches(
  code: string,
  expectedDigest: string,
  secret: string,
): boolean {
  const actual = Buffer.from(digestPasswordChangeCode(code, secret), 'hex');
  const expected = Buffer.from(expectedDigest, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
