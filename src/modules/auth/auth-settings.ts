export interface AuthSettings {
  secret?: Uint8Array;
  accessSeconds: number;
  refreshSeconds: number;
  secureCookie: boolean;
  rateLimitMax: number;
}

export const AUTH_SETTINGS = Symbol('AUTH_SETTINGS');

export function readAuthSettings(env: NodeJS.ProcessEnv): AuthSettings {
  const secret = env.AUTH_JWT_SECRET;
  if (
    secret !== undefined &&
    (!/^[A-Za-z0-9_-]{43}$/.test(secret) ||
      Buffer.from(secret, 'base64url').toString('base64url') !== secret)
  ) {
    throw new Error('AUTH_JWT_SECRET must be a base64url-encoded 32-byte key.');
  }
  return {
    secret: secret ? Buffer.from(secret, 'base64url') : undefined,
    accessSeconds: authInteger(env, 'AUTH_ACCESS_SECONDS', 900, 60, 900),
    refreshSeconds: authInteger(
      env,
      'AUTH_REFRESH_SECONDS',
      604800,
      900,
      2592000,
    ),
    secureCookie: env.NODE_ENV === 'production',
    rateLimitMax: authInteger(env, 'AUTH_RATE_LIMIT_MAX', 15, 1, 100),
  };
}

function authInteger(
  env: NodeJS.ProcessEnv,
  key: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const value = env[key] ?? String(fallback);
  const number = Number(value);
  if (!/^\d+$/.test(value) || number < min || number > max) {
    throw new Error(`${key} must be an integer between ${min} and ${max}.`);
  }
  return number;
}
