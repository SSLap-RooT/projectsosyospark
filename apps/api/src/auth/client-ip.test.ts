import { describe, expect, it } from 'vitest';
import type { Request } from 'express';
import { resolveClientIp, __testing } from './client-ip.js';

function requestWith(headers: Record<string, string>, ip?: string): Request {
  const normalized: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) normalized[key.toLowerCase()] = value;
  return {
    header: (name: string) => normalized[name.toLowerCase()],
    ip,
  } as unknown as Request;
}

describe('resolveClientIp', () => {
  it('uses X-Real-IP, which nginx overwrites with the real peer address', () => {
    const req = requestWith(
      { 'x-real-ip': '198.51.100.9', 'x-forwarded-for': '1.2.3.4' },
      '127.0.0.1',
    );
    expect(resolveClientIp(req)).toBe('198.51.100.9');
  });

  it('IGNORES a spoofed CF-Connecting-IP on the direct-to-origin path', () => {
    // BULGU-R2-01: doğrudan 443'e bağlanan saldırgan bu başlığı serbestçe
    // yazar. nginx onu ezmediği için asla güvenilmemelidir.
    const req = requestWith(
      { 'cf-connecting-ip': '203.0.113.77', 'x-real-ip': '188.132.198.109' },
      '127.0.0.1',
    );
    expect(resolveClientIp(req)).toBe('188.132.198.109');
  });

  it('spoofed CF-Connecting-IP cannot vary the rate-limit key', () => {
    const first = resolveClientIp(
      requestWith(
        { 'cf-connecting-ip': '203.0.113.1', 'x-real-ip': '188.132.198.109' },
        '127.0.0.1',
      ),
    );
    const second = resolveClientIp(
      requestWith(
        { 'cf-connecting-ip': '203.0.113.2', 'x-real-ip': '188.132.198.109' },
        '127.0.0.1',
      ),
    );
    expect(first).toBe(second);
    expect(first).toBe('188.132.198.109');
  });

  it('never trusts CF-Connecting-IP even without X-Real-IP', () => {
    const req = requestWith({ 'cf-connecting-ip': '203.0.113.77' }, '127.0.0.1');
    expect(resolveClientIp(req)).toBe('127.0.0.1');
  });

  it('ignores a spoofed X-Forwarded-For when no trusted header is present', () => {
    const req = requestWith({ 'x-forwarded-for': '203.0.113.77' }, '127.0.0.1');
    // XFF hiç okunmaz; trust proxy çözümlemesine düşer.
    expect(resolveClientIp(req)).toBe('127.0.0.1');
  });

  it('returns undefined when nothing usable is available', () => {
    expect(resolveClientIp(requestWith({}))).toBeUndefined();
  });

  it('normalizeIp takes the first element of a chain and trims it', () => {
    expect(__testing.normalizeIp(' 2001:db8::1 , 10.0.0.1')).toBe('2001:db8::1');
  });

  it('normalizeIp unwraps ::ffff: mapped addresses so keys stay stable', () => {
    expect(__testing.normalizeIp('::ffff:203.0.113.5')).toBe('203.0.113.5');
  });

  it('normalizeIp rejects empty, oversized and malformed values', () => {
    expect(__testing.normalizeIp('')).toBeUndefined();
    expect(__testing.normalizeIp('   ')).toBeUndefined();
    expect(__testing.normalizeIp('a'.repeat(80))).toBeUndefined();
    expect(__testing.normalizeIp('not an ip')).toBeUndefined();
    expect(__testing.normalizeIp('<script>')).toBeUndefined();
  });

  it('different spoofed XFF values cannot change the resolved key', () => {
    const first = resolveClientIp(
      requestWith({ 'x-real-ip': '198.51.100.7', 'x-forwarded-for': '203.0.113.1' }),
    );
    const second = resolveClientIp(
      requestWith({ 'x-real-ip': '198.51.100.7', 'x-forwarded-for': '203.0.113.2' }),
    );
    expect(first).toBe(second);
  });
});
