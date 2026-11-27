import 'reflect-metadata';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Module,
  Param,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterAll, beforeAll, expect, test } from '@jest/globals';
import { IsIn, IsString, Matches } from 'class-validator';
import { Buffer } from 'node:buffer';
import { ApiSuccess } from '../dist/common/api-response.js';
import { PaginationQuery } from '../dist/common/pagination.dto.js';
import { readEnvironment } from '../dist/config/environment.js';
import { configureApp } from '../dist/create-app.js';
import { Prisma } from '../dist/generated/prisma/client.js';

const sensitive = 'private-token-and-password';
const correlationId = 'e8f9085c-dbf6-44cc-af9b-3ba58415ab61';
const entries = [];
const capture = (entry) => entries.push(entry);
const logger = { log: capture, warn: capture, error: capture };

class BodyDto {}
IsString()(BodyDto.prototype, 'name');
class RouteDto {}
Matches(/^[a-z]+$/)(RouteDto.prototype, 'id');
class ListDto extends PaginationQuery {}
IsIn(['name', 'createdAt'])(ListDto.prototype, 'sort');

class FixtureController {
  create(route, body) {
    return { id: route.id, name: body.name };
  }
  list(query) {
    return new ApiSuccess([query.offset], 'Page retrieved', query.metadata(65));
  }
  conflict() {
    throw new Prisma.PrismaClientKnownRequestError(sensitive, {
      code: 'P2002',
      clientVersion: '7.10.1',
      meta: { target: sensitive },
    });
  }
  httpError() {
    throw new BadRequestException(sensitive);
  }
  failure() {
    throw new Error(sensitive);
  }
  noContent() {
    return { ignored: true };
  }
  download() {
    return new StreamableFile(Buffer.from('file contents'), {
      type: 'application/octet-stream',
    });
  }
}

const fixture = FixtureController.prototype;
function route(handler, decorator, parameters = []) {
  for (const [index, [parameter]] of parameters.entries()) {
    parameter(fixture, handler, index);
  }
  globalThis.Reflect.defineMetadata(
    'design:paramtypes',
    parameters.map(([, parameterType]) => parameterType),
    fixture,
    handler,
  );
  decorator(
    fixture,
    handler,
    Object.getOwnPropertyDescriptor(fixture, handler),
  );
}
Controller('foundation')(FixtureController);
route('create', Post('items/:id'), [
  [Param(), RouteDto],
  [Body(), BodyDto],
]);
route('list', Get('items'), [[Query(), ListDto]]);
route('conflict', Get('conflict'));
route('httpError', Get('http-error'));
route('failure', Get('failure'));
route('noContent', Get('no-content'));
route('noContent', HttpCode(204));
route('download', Get('download'));
class FixtureModule {}
Module({ controllers: [FixtureController] })(FixtureModule);

let app;
let base;
beforeAll(async () => {
  app = await NestFactory.create(FixtureModule, {
    bodyParser: false,
    logger: false,
  });
  configureApp(
    app,
    readEnvironment({ NODE_ENV: 'production', BODY_LIMIT_BYTES: '1024' }),
    logger,
  );
  await app.listen(0, '127.0.0.1');
  base = (await app.getUrl()) + '/api/v1/foundation';
});
afterAll(async () => app?.close());

function post(id, body, headers = {}) {
  return globalThis.fetch(base + '/items/' + id, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

test('validates bodies and parameters and wraps successful JSON', async () => {
  const created = await post('abc', { name: 'Package' });
  expect(created.status).toBe(201);
  expect(await created.json()).toEqual({
    success: true,
    message: 'Request successful',
    data: { id: 'abc', name: 'Package' },
  });
  const invalid = await post('abc', { name: 4, vendorId: sensitive });
  const envelope = await invalid.json();
  expect(invalid.status).toBe(400);
  expect(envelope).toMatchObject({
    success: false,
    errorCode: 'VALIDATION_ERROR',
    errors: expect.arrayContaining([
      { field: 'vendorId', message: 'Unexpected field' },
      { field: 'name', message: 'Invalid value' },
    ]),
  });
  expect(JSON.stringify(envelope)).not.toContain(sensitive);
  const invalidRoute = await post('123', { name: 'Package' });
  expect(invalidRoute.status).toBe(400);
  expect((await invalidRoute.json()).errors).toContainEqual({
    field: 'id',
    message: 'Invalid value',
  });
});

test('validates pagination and sort allowlists and keeps a single envelope', async () => {
  const result = await globalThis.fetch(
    base + '/items?sort=name&page=2&limit=10',
  );
  expect(await result.json()).toEqual({
    success: true,
    message: 'Page retrieved',
    data: [10],
    meta: { page: 2, limit: 10, total: 65, totalPages: 7 },
  });
  for (const query of [
    'sort=name&page=0',
    'sort=name&page=1e3',
    'sort=name&limit=101',
    'sort=name&limit=1&limit=2',
    'sort=password',
  ]) {
    const invalid = await globalThis.fetch(base + '/items?' + query);
    expect(invalid.status).toBe(400);
    expect((await invalid.json()).errorCode).toBe('VALIDATION_ERROR');
  }
});

test.each([
  ['conflict', 409, 'CONFLICT'],
  ['http-error', 400, 'BAD_REQUEST'],
  ['failure', 500, 'INTERNAL_ERROR'],
  ['missing', 404, 'NOT_FOUND'],
])('maps %s to a safe response', async (path, status, code) => {
  const result = await globalThis.fetch(base + '/' + path);
  expect(result.status).toBe(status);
  const body = await result.json();
  expect(body.errorCode).toBe(code);
  expect(body.requestId).toBe(result.headers.get('x-request-id'));
  expect(JSON.stringify(body)).not.toContain(sensitive);
});

test('handles malformed and oversized bodies centrally', async () => {
  const result = await globalThis.fetch(base + '/items/abc', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{"name":',
  });
  expect(result.status).toBe(400);
  expect((await result.json()).errorCode).toBe('BAD_REQUEST');
  const large = await post('abc', { name: 'a'.repeat(1100) });
  expect(large.status).toBe(413);
  expect((await large.json()).errorCode).toBe('PAYLOAD_TOO_LARGE');
});

test('preserves empty responses and streamable files', async () => {
  const empty = await globalThis.fetch(base + '/no-content');
  expect(empty.status).toBe(204);
  expect(await empty.text()).toBe('');
  const file = await globalThis.fetch(base + '/download');
  expect(file.headers.get('content-type')).toBe('application/octet-stream');
  expect(await file.text()).toBe('file contents');
});

test('correlates requests and only logs safe metadata', async () => {
  const result = await post(
    'privatepath',
    { name: sensitive },
    {
      authorization: 'Bearer ' + sensitive,
      'X-Request-Id': correlationId,
    },
  );
  await result.text();
  expect(result.headers.get('x-request-id')).toBe(correlationId);
  expect(entries).toContainEqual(
    expect.objectContaining({
      event: 'http.request.completed',
      requestId: correlationId,
      method: 'POST',
      path: '/api/v1/foundation/items/:id',
      statusCode: 201,
      durationMs: expect.any(Number),
    }),
  );
  expect(JSON.stringify(entries)).not.toMatch(
    /privatepath|private-token-and-password/,
  );
  const replaced = await globalThis.fetch(
    base + '/failure?token=' + sensitive,
    {
      headers: { 'X-Request-Id': sensitive },
    },
  );
  expect(replaced.headers.get('x-request-id')).toMatch(/^[a-f0-9-]{36}$/);
  await replaced.text();
  expect(JSON.stringify(entries)).not.toContain(sensitive);
});

test('returns a traced 429 after the configured IP quota', async () => {
  const limited = await NestFactory.create(FixtureModule, {
    bodyParser: false,
    logger: false,
  });
  configureApp(limited, readEnvironment({ RATE_LIMIT_MAX: '1' }), false);
  try {
    await limited.listen(0, '127.0.0.1');
    const url = (await limited.getUrl()) + '/api/v1/foundation/items?sort=name';
    expect((await globalThis.fetch(url)).status).toBe(200);
    const rejected = await globalThis.fetch(url);
    expect(rejected.status).toBe(429);
    expect(rejected.headers.get('retry-after')).toBeTruthy();
    expect(await rejected.json()).toMatchObject({
      success: false,
      errorCode: 'RATE_LIMIT_EXCEEDED',
      requestId: rejected.headers.get('x-request-id'),
    });
  } finally {
    await limited.close();
  }
});
