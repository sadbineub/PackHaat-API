import type { LoggerService } from '@nestjs/common';
import type { RequestHandler } from 'express';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function requestTracing(logger: LoggerService | false): RequestHandler {
  return (request, response, next) => {
    const inboundId = request.get('X-Request-Id');
    const requestId =
      inboundId && UUID.test(inboundId) ? inboundId : randomUUID();
    const start = performance.now();
    response.setHeader('X-Request-Id', requestId);

    response.once('finish', () => {
      if (!logger) return;
      const route: unknown = request.route?.path;
      const entry = {
        event: 'http.request.completed',
        requestId,
        method: request.method,
        path: typeof route === 'string' ? route : '[unmatched or middleware]',
        statusCode: response.statusCode,
        durationMs: Math.round((performance.now() - start) * 100) / 100,
      };
      if (response.statusCode >= 500) logger.error(entry, 'HTTP');
      else if (response.statusCode >= 400) logger.warn(entry, 'HTTP');
      else logger.log(entry, 'HTTP');
    });
    next();
  };
}
