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
  it('prefers the Cloudflare edge header, which the edge overwrites', () => {
    const req = requestWith({
      'cf-connecting-ip': '198.51.100.7',
      'x-real-ip': '10.0.0.1',
      'x-forwarded-for': '1.2.3.4, 198.51.100.7',
    });
    expect(resolveClientIp(req)).toBe('198.51.100.7');
  });

  it('ignores a spoofed X-Forwarded-For when no trusted header is present', () => {
    const req = requestWith({ 'x-forwarded-for': '203.0.113.77' }, '127.0.0.1');
    // XFF hiç okunmaz; trust proxy çözümlemesine düşer.
    expect(resolveClientIp(req)).toBe('127.0.0.1');
  });

  it('falls back to X-Real-IP before req.ip', () => {
    const req = requestWith({ 'x-real-ip': '198.51.100.9' }, '127.0.0.1');
    expect(resolveClientIp(req)).toBe('198.51.100.9');
  });

  it('returns undefined when nothing usable is available', () => {
    expect(resolveClientIp(requestWith({}))).toBeUndefined();
  });

  it('normalizeIp takes the first element of a chain and trims it', () => {
    expect(__testing.normalizeIp(' 2001:db8::1 , 10.0.0.1')).toBe('2001:db8::1');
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
      requestWith({ 'cf-connecting-ip': '198.51.100.7', 'x-forwarded-for': '203.0.113.1' }),
    );
    const second = resolveClientIp(
      requestWith({ 'cf-connecting-ip': '198.51.100.7', 'x-forwarded-for': '203.0.113.2' }),
    );
    expect(first).toBe(second);
  });
});
