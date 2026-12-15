import type { RequestHandler } from 'express';
import type { AppLogger } from './logger.js';

export function requestLogMiddleware(logger: Pick<AppLogger, 'info'>): RequestHandler {
  return (req, res, next) => {
    const started = Date.now();
    res.on('finish', () => {
      // Express resolves the route after this middleware runs. Never fall back
      // to the URL, even for errors or 404s, as path segments can be secrets.
      const template: unknown = req.route?.path;
      logger.info({
        msg: 'request',
        method: req.method,
        path: typeof template === 'string' && template ? template : '[unmatched]',
        statusCode: res.statusCode,
        durationMs: Date.now() - started,
        requestId: req.header('x-request-id'),
      });
    });
    next();
  };
}
