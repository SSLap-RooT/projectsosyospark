import type { ArgumentsHost } from '@nestjs/common';
import { HttpException, HttpStatus } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AuthHttpException } from '../auth/auth.errors.js';
import { SafeHttpExceptionFilter } from './http-exception.filter.js';

describe('SafeHttpExceptionFilter cache policy', () => {
  it.each([
    ['authentication rejection', new AuthHttpException('UNAUTHORIZED', 401, 'Login required'), 401],
    ['HTTP rejection', new HttpException('Not found', HttpStatus.NOT_FOUND), 404],
    ['credit rejection', new Error('INSUFFICIENT_PARTICIPATION_CREDITS'), 409],
    ['unexpected failure', new Error('storage unavailable'), 500],
  ])('prevents caching of %s', (_label, error, status) => {
    const headers = new Map([['Cache-Control', 'public, max-age=300']]);
    const response = {
      setHeader: (name: string, value: string) => headers.set(name, value),
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    };
    const host = {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => ({ header: () => 'fixture-request' }),
      }),
    } as unknown as ArgumentsHost;
    new SafeHttpExceptionFilter().catch(error, host);
    expect(headers.get('Cache-Control')).toBe('no-store');
    expect(response.status).toHaveBeenCalledWith(status);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: 'fixture-request' }),
    );
  });
});
