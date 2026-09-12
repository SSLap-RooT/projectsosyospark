import type { Agent } from 'supertest';
import { DEMO_ORIGIN } from './demo-catalog.js';

export class DemoHttpError extends Error {
  constructor(
    readonly method: string,
    readonly path: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`${method} ${path} -> ${status}: ${safeBody(body)}`);
  }
}

export class DemoSession {
  constructor(readonly agent: Agent) {}

  async json<T = Record<string, unknown>>(
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    path: string,
    options: {
      body?: unknown;
      expected?: number | readonly number[];
      query?: Record<string, string>;
    } = {},
  ): Promise<{ status: number; body: T }> {
    let request = this.agent[method](path).set('Origin', DEMO_ORIGIN);
    if (options.query) {
      request = request.query(options.query);
    }
    if (options.body !== undefined && options.body !== null) {
      request = request.send(options.body as object);
    }
    const response = await request;
    assertStatus(method, path, response.status, response.body, options.expected);
    return { status: response.status, body: response.body as T };
  }

  async binary(
    method: 'post',
    path: string,
    body: Buffer,
    contentType: string,
    options: { expected?: number | readonly number[]; query?: Record<string, string> } = {},
  ) {
    let request = this.agent[method](path)
      .set('Origin', DEMO_ORIGIN)
      .set('Content-Type', contentType);
    if (options.query) {
      request = request.query(options.query);
    }
    const response = await request.send(body);
    assertStatus(method, path, response.status, response.body, options.expected);
    return { status: response.status, body: response.body as Record<string, unknown> };
  }
}

function assertStatus(
  method: string,
  path: string,
  status: number,
  body: unknown,
  expected?: number | readonly number[],
) {
  if (!expected) {
    return;
  }
  const allowed = Array.isArray(expected) ? expected : [expected];
  if (!allowed.includes(status)) {
    throw new DemoHttpError(method.toUpperCase(), path, status, body);
  }
}

function safeBody(body: unknown): string {
  try {
    return JSON.stringify(body);
  } catch {
    return String(body);
  }
}
