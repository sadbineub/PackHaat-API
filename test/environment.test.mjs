import { describe, expect, test } from '@jest/globals';
import { readEnvironment } from '../dist/config/environment.js';

describe('environment validation', () => {
  test('uses local defaults in development and keeps production opt-in', () => {
    expect(readEnvironment({})).toMatchObject({
      port: 3000,
      corsOrigins: ['http://localhost:5173'],
      swaggerEnabled: true,
      logLevel: 'info',
      rateLimitWindowMs: 60000,
      rateLimitMax: 120,
      bodyLimitBytes: 102400,
    });
    expect(readEnvironment({ NODE_ENV: 'production' })).toMatchObject({
      port: 3000,
      corsOrigins: [],
      swaggerEnabled: false,
    });
  });

  test('reads explicitly configured origins and port', () => {
    expect(
      readEnvironment({
        NODE_ENV: 'production',
        PORT: '8080',
        CORS_ORIGINS:
          'https://packhaat.example, https://admin.packhaat.example',
        SWAGGER_ENABLED: 'true',
      }),
    ).toMatchObject({
      port: 8080,
      corsOrigins: [
        'https://packhaat.example',
        'https://admin.packhaat.example',
      ],
      swaggerEnabled: true,
    });
  });

  test.each([
    [{ NODE_ENV: 'staging' }, 'NODE_ENV'],
    [{ PORT: '0' }, 'PORT'],
    [{ PORT: '65536' }, 'PORT'],
    [{ PORT: '1e3' }, 'PORT'],
    [{ CORS_ORIGINS: '*' }, 'CORS_ORIGINS'],
    [{ CORS_ORIGINS: 'https://packhaat.example/path' }, 'CORS_ORIGINS'],
    [{ SWAGGER_ENABLED: 'yes' }, 'SWAGGER_ENABLED'],
    [{ DATABASE_URL: 'postgresql://user@localhost/test' }, 'DATABASE_URL'],
    [{ DATABASE_URL: 'mysql://user@localhost' }, 'DATABASE_URL'],
    [{ LOG_LEVEL: 'trace' }, 'LOG_LEVEL'],
    [{ RATE_LIMIT_WINDOW_MS: '999' }, 'RATE_LIMIT_WINDOW_MS'],
    [{ RATE_LIMIT_MAX: '0' }, 'RATE_LIMIT_MAX'],
    [{ BODY_LIMIT_BYTES: '1mb' }, 'BODY_LIMIT_BYTES'],
  ])('rejects invalid configuration %j', (env, field) => {
    expect(() => readEnvironment(env)).toThrow(field);
  });

  test('preserves an encoded MySQL URL and accepts an empty configuration', () => {
    const url = 'mysql://user:p%40ss@127.0.0.1:3306/packhaat_test';
    expect(readEnvironment({ DATABASE_URL: url }).databaseUrl).toBe(url);
    expect(readEnvironment({ DATABASE_URL: ' ' }).databaseUrl).toBeUndefined();
  });
});
