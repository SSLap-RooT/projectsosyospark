import { createServer } from 'node:http';
import { once } from 'node:events';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

describe('Supertest shared listener lifecycle', () => {
  it('keeps a suite-owned listener open between overlapping fixture steps', async () => {
    const server = createServer((_request, response) => response.end('ok'));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const close = vi.spyOn(server, 'close');
    try {
      const first = request.agent(server);
      const second = request.agent(server);
      // Construct both requests before the first finishes, as parallel fixture
      // chains do. Supertest must not own/close their shared listener.
      const initial = first.post('/register');
      const pending = second.post('/register');
      expect((await initial).status).toBe(200);
      expect(close).not.toHaveBeenCalled();
      expect(server.listening).toBe(true);
      const responses = await Promise.all([pending, first.post('/login')]);
      expect(responses.map((response) => response.status)).toEqual([200, 200]);
      expect(close).not.toHaveBeenCalled();
    } finally {
      close.mockRestore();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  });
});
