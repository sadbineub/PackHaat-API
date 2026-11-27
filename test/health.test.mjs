import { afterAll, beforeAll, expect, test } from '@jest/globals';
import process from 'node:process';
import { createApp } from '../dist/create-app.js';
import { readEnvironment } from '../dist/config/environment.js';

const origin = 'http://localhost:5173';
let app;
let url;

beforeAll(async () => {
  app = await createApp(readEnvironment({}), { logger: false });
  await app.listen(0, '127.0.0.1');
  url = await app.getUrl();
});

afterAll(async () => {
  await app?.close();
});

test('serves versioned JSON liveness with security and cache headers', async () => {
  const response = await globalThis.fetch(url + '/api/v1/health/live');
  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toContain('application/json');
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  expect(await response.json()).toEqual({ status: 'ok' });
});

test('rejects unversioned liveness', async () => {
  const response = await globalThis.fetch(url + '/api/health/live');
  expect(response.status).toBe(404);
});

test('returns a generic 503 when database configuration is absent', async () => {
  const response = await globalThis.fetch(url + '/api/v1/health/ready');
  expect(response.status).toBe(503);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.json()).toMatchObject({
    success: false,
    message: 'Database unavailable',
    errorCode: 'DATABASE_UNAVAILABLE',
    requestId: response.headers.get('x-request-id'),
  });
});

test('keeps liveness available when the configured database cannot be reached', async () => {
  const unavailableApp = await createApp(
    readEnvironment({ DATABASE_URL: 'mysql://test@127.0.0.1:1/packhaat_test' }),
    { logger: false },
  );
  try {
    await unavailableApp.listen(0, '127.0.0.1');
    const base = await unavailableApp.getUrl();
    const readiness = await globalThis.fetch(base + '/api/v1/health/ready');
    const liveness = await globalThis.fetch(base + '/api/v1/health/live');
    expect(readiness.status).toBe(503);
    expect((await readiness.json()).message).toBe('Database unavailable');
    expect(liveness.status).toBe(200);
  } finally {
    await unavailableApp.close();
  }
}, 15000);

const testDatabaseUrl = process.env.PACKHAAT_TEST_DATABASE_URL;
const databaseTest = testDatabaseUrl ? test : test.skip;

databaseTest(
  'reports readiness with a dedicated MySQL database',
  async () => {
    const databaseApp = await createApp(
      readEnvironment({ NODE_ENV: 'test', DATABASE_URL: testDatabaseUrl }),
      { logger: false },
    );
    try {
      await databaseApp.listen(0, '127.0.0.1');
      const response = await globalThis.fetch(
        (await databaseApp.getUrl()) + '/api/v1/health/ready',
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: 'ok' });
    } finally {
      await databaseApp.close();
    }
  },
  15000,
);

test('permits CORS preflight from a configured origin', async () => {
  const response = await globalThis.fetch(url + '/api/v1/health/live', {
    method: 'OPTIONS',
    headers: { Origin: origin, 'Access-Control-Request-Method': 'GET' },
  });
  expect(response.status).toBe(204);
  expect(response.headers.get('access-control-allow-origin')).toBe(origin);
});

test('omits CORS permission for an unlisted origin', async () => {
  const response = await globalThis.fetch(url + '/api/v1/health/live', {
    headers: { Origin: 'https://other.example' },
  });
  expect(response.headers.get('access-control-allow-origin')).toBeNull();
});

test('serves Swagger UI and documents the versioned endpoint', async () => {
  const ui = await globalThis.fetch(url + '/docs');
  expect(ui.status).toBe(200);
  expect(await ui.text()).toContain('Swagger UI');
  const script = await globalThis.fetch(url + '/docs/swagger-ui-init.js');
  expect(script.status).toBe(200);
  await script.body?.cancel();
  const response = await globalThis.fetch(url + '/docs/openapi.json');
  expect(response.status).toBe(200);
  const { paths } = await response.json();
  expect(paths['/api/v1/health/live'].get.responses['200']).toBeDefined();
  expect(paths['/api/v1/health/ready'].get.responses['503']).toBeDefined();
});

test('disables both Swagger routes with production defaults', async () => {
  const productionApp = await createApp(
    readEnvironment({ NODE_ENV: 'production' }),
    {
      logger: false,
    },
  );
  try {
    await productionApp.listen(0, '127.0.0.1');
    const productionUrl = await productionApp.getUrl();
    for (const path of ['/docs', '/docs/openapi.json']) {
      const response = await globalThis.fetch(productionUrl + path);
      expect(response.status).toBe(404);
    }
  } finally {
    await productionApp.close();
  }
});
