import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { requestLogMiddleware } from './request-log.js';

describe('request logging', () => {
  it.each([
    ['/api/v1/campaigns/redeem/:code', 200],
    ['/api/v1/news/:publicId/media/:token', 403],
    [undefined, 404],
    [/unusual/, 400],
  ] as const)('logs only the registered route for %s', (template, statusCode) => {
    const info = vi.fn();
    const req = {
      method: 'GET',
      path: '/api/v1/campaigns/redeem/dummy-code',
      originalUrl: '/api/v1/campaigns/redeem/dummy-code?token=dummy-query',
      header: (name: string) => (name === 'x-request-id' ? 'test-id' : 'dummy-header'),
    } as Request;
    const res = Object.assign(new EventEmitter(), { statusCode }) as Response;
    const next = vi.fn();
    requestLogMiddleware({ info })(req, res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(info).not.toHaveBeenCalled();
    if (template) req.route = { path: template };
    res.emit('finish');
    expect(info).toHaveBeenCalledWith({
      msg: 'request',
      method: 'GET',
      path: typeof template === 'string' ? template : '[unmatched]',
      statusCode,
      durationMs: expect.any(Number),
      requestId: 'test-id',
    });
    expect(JSON.stringify(info.mock.calls)).not.toContain('dummy');
  });
});
