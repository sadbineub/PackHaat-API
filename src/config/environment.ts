import {
  readAuthSettings,
  type AuthSettings,
} from '../modules/auth/auth-settings.js';

export interface Environment {
  port: number;
  corsOrigins: string[];
  swaggerEnabled: boolean;
  databaseUrl?: string;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  rateLimitWindowMs: number;
  rateLimitMax: number;
  bodyLimitBytes: number;
  auth: AuthSettings;
}

function boundedInteger(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = env[name] ?? String(fallback);
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }
  return value;
}

export function readDatabaseUrl(value: string | undefined): string | undefined {
  const input = value?.trim();
  if (!input) return undefined;

  const url = URL.parse(input);
  if (
    !url ||
    url.protocol !== 'mysql:' ||
    !url.hostname ||
    !url.username ||
    !/^\/[^/]+$/.test(url.pathname) ||
    url.port === '0' ||
    url.hash
  ) {
    throw new Error(
      'DATABASE_URL must be a MySQL URL with a username, host, and database name.',
    );
  }
  return input;
}

export function readEnvironment(env: NodeJS.ProcessEnv): Environment {
  const mode = env.NODE_ENV ?? 'development';
  if (!['development', 'test', 'production'].includes(mode)) {
    throw new Error('NODE_ENV must be development, test, or production.');
  }

  const port = boundedInteger(env, 'PORT', 3000, 1, 65535);
  const logLevel = env.LOG_LEVEL ?? (mode === 'test' ? 'error' : 'info');
  if (
    logLevel !== 'debug' &&
    logLevel !== 'info' &&
    logLevel !== 'warn' &&
    logLevel !== 'error'
  ) {
    throw new Error('LOG_LEVEL must be debug, info, warn, or error.');
  }

  const swagger = env.SWAGGER_ENABLED ?? String(mode === 'development');
  if (swagger !== 'true' && swagger !== 'false') {
    throw new Error('SWAGGER_ENABLED must be true or false.');
  }

  const configuredOrigins =
    env.CORS_ORIGINS ?? (mode === 'development' ? 'http://localhost:5173' : '');
  const corsOrigins = configuredOrigins.trim()
    ? configuredOrigins.split(',').map((origin) => {
        const value = origin.trim();
        const url = URL.parse(value);
        if (
          !url ||
          !['http:', 'https:'].includes(url.protocol) ||
          url.origin !== value
        ) {
          throw new Error(
            'CORS_ORIGINS must contain comma-separated HTTP(S) origins without paths.',
          );
        }
        return value;
      })
    : [];

  return {
    port,
    corsOrigins,
    swaggerEnabled: swagger === 'true',
    databaseUrl: readDatabaseUrl(env.DATABASE_URL),
    logLevel,
    rateLimitWindowMs: boundedInteger(
      env,
      'RATE_LIMIT_WINDOW_MS',
      60_000,
      1000,
      3_600_000,
    ),
    rateLimitMax: boundedInteger(env, 'RATE_LIMIT_MAX', 120, 1, 100_000),
    bodyLimitBytes: boundedInteger(
      env,
      'BODY_LIMIT_BYTES',
      102_400,
      1024,
      10_485_760,
    ),
    auth: readAuthSettings(env),
  };
}
