import { afterAll, beforeAll, expect, jest, test } from '@jest/globals';
import { SignJWT } from 'jose';
import { Buffer } from 'node:buffer';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../dist/database/prisma/prisma.service.js';
import { readEnvironment } from '../dist/config/environment.js';
import { createApp } from '../dist/create-app.js';
import { Prisma } from '../dist/generated/prisma/client.js';
import { AccountMailer } from '../dist/modules/auth/account-mailer.js';
import {
  AccessTokens,
  digestToken,
  hashPassword,
  matchesPassword,
} from '../dist/modules/auth/auth-crypto.js';
import { AuthService } from '../dist/modules/auth/auth-service.js';

const key = randomBytes(32);
const env = readEnvironment({
  NODE_ENV: 'production',
  AUTH_JWT_SECRET: key.toString('base64url'),
  AUTH_RATE_LIMIT_MAX: '100',
  RATE_LIMIT_MAX: '1000',
  CORS_ORIGINS: 'https://shop.example',
});
const userId = 'ada3c663-9a74-4026-bff7-e897cba49737';
const sessionId = 'bbc5dbc9-aa6e-4c91-86af-fd627b0137e0';
const email = 'buyer@example.com';
const password = 'a long, test-only phrase';
const rawRefresh = Buffer.alloc(32, 5).toString('base64url');
const resetToken = Buffer.alloc(32, 6).toString('base64url');
const verifiedAt = new Date();

let app;
let url;
let passwordHash;
let principalRow;
let access;
const userCreate = jest.fn();
const sessionCreate = jest.fn();
const revoke = jest.fn();
const deliver = jest.fn(async () => {});
const prisma = {
  user: {
    create: userCreate,
    findUnique: async ({ where }) =>
      where.id
        ? principalRow
        : where.email === email && principalRow
          ? { ...principalRow, passwordHash }
          : null,
    count: async () => 1,
  },
  userSession: {
    create: sessionCreate,
    findFirst: async () => (principalRow ? { user: principalRow } : null),
    updateMany: revoke,
  },
  $queryRaw: async () => [],
  $transaction: async (work) =>
    typeof work === 'function' ? work(prisma) : Promise.all(work),
};

beforeAll(async () => {
  passwordHash = await hashPassword(password);
  setPrincipal();
  app = await createApp(env, { logger: false });
  const provider = app.get(PrismaService);
  Object.defineProperties(provider, {
    configured: { value: true },
    client: { value: prisma },
  });
  app.get(AccountMailer).deliver = deliver;
  access = await app.get(AccessTokens).issue(userId, sessionId);
  await app.listen(0, '127.0.0.1');
  url = (await app.getUrl()) + '/api/v1';
});
afterAll(async () => app?.close());

function setPrincipal(code = 'CUSTOMER', permissions = [], status = 'ACTIVE') {
  principalRow = {
    id: userId,
    email,
    status,
    emailVerifiedAt: verifiedAt,
    roles: [
      {
        role: {
          code,
          permissions: permissions.map((code) => ({ permission: { code } })),
        },
      },
    ],
  };
}

function request(path, options = {}) {
  const { body, method = 'GET', token, headers } = options;
  return globalThis.fetch(url + path, {
    method,
    headers: {
      ...(body && { 'content-type': 'application/json' }),
      ...(token && { authorization: 'Bearer ' + token }),
      ...headers,
    },
    ...(body && { body: JSON.stringify(body) }),
  });
}

test('hashes passwords with Argon2id and checks matches', async () => {
  expect(passwordHash).toMatch(/^\$argon2id\$/);
  expect(passwordHash).not.toContain(password);
  await expect(matchesPassword(passwordHash, password)).resolves.toBe(true);
  await expect(matchesPassword(passwordHash, 'wrong password')).resolves.toBe(
    false,
  );
});

test('registers with CUSTOMER and never returns or stores a raw verification token', async () => {
  userCreate.mockResolvedValueOnce({ id: userId });
  const response = await request('/auth/register', {
    method: 'POST',
    body: { email: 'BUYER@Example.com', password },
  });
  expect(response.status).toBe(202);
  const body = await response.json();
  expect(body.data).toBeNull();
  const data = userCreate.mock.lastCall[0].data;
  expect(data.email).toBe(email);
  expect(data.roles.create.role.connect.code).toBe('CUSTOMER');
  expect(data.passwordHash).toMatch(/^\$argon2id\$/);
  const message = deliver.mock.lastCall[0];
  expect(data.accountTokens.create.digest).toBe(digestToken(message.token));
  expect(JSON.stringify(body)).not.toContain(message.token);
});

test('gives duplicate registration the same public response', async () => {
  userCreate.mockRejectedValueOnce(
    new Prisma.PrismaClientKnownRequestError('private email', {
      code: 'P2002',
      clientVersion: '7.10.1',
    }),
  );
  const response = await request('/auth/register', {
    method: 'POST',
    body: { email, password },
  });
  expect(response.status).toBe(202);
  expect(await response.json()).toEqual({
    success: true,
    message: 'If the account is eligible, an email will be sent',
    data: null,
  });
});

test.each([
  { email, password, roles: ['SUPER_ADMIN'] },
  { email, password, permissions: ['roles.manage'] },
  { email: 'invalid-email', password: 'short' },
])('rejects invalid registration input', async (body) => {
  const response = await request('/auth/register', { method: 'POST', body });
  expect(response.status).toBe(400);
  expect((await response.json()).errorCode).toBe('VALIDATION_ERROR');
});

test('signs in, sets a secure refresh cookie, and requires the CSRF header', async () => {
  const blocked = await request('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  expect(blocked.status).toBe(403);
  sessionCreate.mockResolvedValueOnce({
    id: sessionId,
    expiresAt: new Date(Date.now() + 60_000),
  });
  const response = await request('/auth/login', {
    method: 'POST',
    body: { email, password },
    headers: { 'X-PackHaat-Client': '1' },
  });
  expect(response.status).toBe(200);
  const cookie = response.headers.get('set-cookie');
  expect(cookie).toMatch(/__Host-packhaat_refresh=[A-Za-z0-9_-]{43}/);
  expect(cookie).toMatch(/HttpOnly/);
  expect(cookie).toMatch(/Secure/);
  expect(cookie).toMatch(/SameSite=Lax/);
  const body = await response.json();
  const raw = cookie.split(';')[0].split('=')[1];
  expect(sessionCreate.mock.lastCall[0].data.refreshTokens.create.digest).toBe(
    digestToken(raw),
  );
  expect(JSON.stringify(body)).not.toContain(raw);
  expect(JSON.stringify(body)).not.toContain(passwordHash);
  const me = await request('/auth/me', { token: body.data.accessToken });
  expect(me.status).toBe(200);
  expect((await me.json()).data).toMatchObject({
    id: userId,
    roles: ['CUSTOMER'],
    permissions: [],
  });
});

test('returns the same status for wrong credentials, unknown and suspended accounts', async () => {
  for (const body of [
    { email, password: 'wrong' },
    { email: 'absent@example.com', password },
  ]) {
    const result = await request('/auth/login', {
      method: 'POST',
      body,
      headers: { 'X-PackHaat-Client': '1' },
    });
    expect(result.status).toBe(401);
    expect((await result.json()).message).toBe('Authentication required');
  }
  setPrincipal('CUSTOMER', [], 'SUSPENDED');
  try {
    const result = await request('/auth/login', {
      method: 'POST',
      body: { email, password },
      headers: { 'X-PackHaat-Client': '1' },
    });
    expect(result.status).toBe(401);
    expect((await request('/auth/me', { token: access })).status).toBe(401);
  } finally {
    setPrincipal();
  }
});

test('rejects missing, tampered, expired, and revoked access tokens', async () => {
  const expired = await new SignJWT({ sid: sessionId })
    .setProtectedHeader({ alg: 'HS256', typ: 'at+jwt' })
    .setIssuer('packhaat-api')
    .setAudience('packhaat-api:access')
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(1)
    .sign(key);
  const altered = access.replace(/\.[^.]+$/, '.invalid');
  for (const token of [undefined, expired, altered]) {
    expect((await request('/auth/me', { token })).status).toBe(401);
  }
  const original = principalRow;
  principalRow = null;
  try {
    expect((await request('/auth/me', { token: access })).status).toBe(401);
  } finally {
    principalRow = original;
  }
});

test('checks permission and role independently and protects privileged targets', async () => {
  const path = '/admin/users/' + userId;
  const originalFind = prisma.user.findUnique;
  expect((await request(path, { token: access })).status).toBe(403);
  setPrincipal('ADMIN', ['users.view', 'users.suspend']);
  try {
    expect((await request(path, { token: access })).status).toBe(200);
    expect(
      (
        await request(path + '/status', {
          token: access,
          method: 'PATCH',
          body: { status: 'SUSPENDED' },
        })
      ).status,
    ).toBe(403);
    setPrincipal('SUPER_ADMIN', ['users.suspend']);
    expect((await request(path, { token: access })).status).toBe(403);
    prisma.user.findUnique = async () => ({ roles: [{ roleId: sessionId }] });
    expect(
      (
        await request(path + '/status', {
          token: access,
          method: 'PATCH',
          body: { status: 'SUSPENDED' },
        })
      ).status,
    ).toBe(403);
  } finally {
    prisma.user.findUnique = originalFind;
    setPrincipal();
  }
});

test('handles cookie refresh and email verification HTTP routes', async () => {
  const service = app.get(AuthService);
  const refresh = jest.spyOn(service, 'refresh').mockResolvedValueOnce({
    accessToken: access,
    refreshToken: resetToken,
    expiresAt: new Date(Date.now() + 60_000),
  });
  const consume = jest
    .spyOn(service, 'consumeAccountToken')
    .mockResolvedValueOnce(undefined);
  try {
    const refreshed = await request('/auth/refresh', {
      method: 'POST',
      headers: {
        'X-PackHaat-Client': '1',
        Cookie: '__Host-packhaat_refresh=' + rawRefresh,
      },
    });
    expect(refreshed.status).toBe(200);
    expect(refresh).toHaveBeenCalledWith(rawRefresh);
    expect(refreshed.headers.get('set-cookie')).toContain(resetToken);
    expect(JSON.stringify(await refreshed.json())).not.toContain(resetToken);
    const verified = await request('/auth/verify-email', {
      method: 'POST',
      body: { token: resetToken },
    });
    expect(verified.status).toBe(204);
    expect(consume).toHaveBeenCalledWith(resetToken, 'VERIFY_EMAIL');
  } finally {
    refresh.mockRestore();
    consume.mockRestore();
  }
});

test('permits cookie CORS only on the configured frontend and throttles auth POSTs', async () => {
  const limited = await createApp(
    readEnvironment({
      CORS_ORIGINS: 'https://shop.example',
      AUTH_RATE_LIMIT_MAX: '1',
    }),
    { logger: false },
  );
  try {
    await limited.listen(0, '127.0.0.1');
    const route = (await limited.getUrl()) + '/api/v1/auth/register';
    for (const origin of [
      'https://shop.example',
      'https://untrusted.example',
    ]) {
      const preflight = await globalThis.fetch(route, {
        method: 'OPTIONS',
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'x-packhaat-client',
        },
      });
      expect(preflight.headers.get('access-control-allow-origin')).toBe(
        origin === 'https://shop.example' ? origin : null,
      );
      if (origin === 'https://shop.example') {
        expect(preflight.headers.get('access-control-allow-credentials')).toBe(
          'true',
        );
      }
    }
    const send = () =>
      globalThis.fetch(route, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
    expect((await send()).status).toBe(400);
    expect((await send()).status).toBe(429);
  } finally {
    await limited.close();
  }
});

test('revokes the current session or all sessions and clears the refresh cookie', async () => {
  for (const path of ['/auth/logout', '/auth/logout-all']) {
    const response = await request(path, {
      method: 'POST',
      token: access,
      headers: { 'X-PackHaat-Client': '1' },
    });
    expect(response.status).toBe(204);
    expect(response.headers.get('set-cookie')).toMatch(
      /^__Host-packhaat_refresh=;/,
    );
    expect(revoke.mock.lastCall[0].where).toEqual({
      userId,
      revokedAt: null,
      ...(path === '/auth/logout' && { id: sessionId }),
    });
  }
});

function testService(db) {
  return new AuthService(
    { configured: true, client: db },
    new AccessTokens(env.auth),
    { deliver },
    env.auth,
  );
}

test.each([false, true])(
  'rotates once and revokes on replay (concurrent=%s)',
  async (concurrent) => {
    const tokens = new Map([
      [digestToken(rawRefresh), { sessionId, usedAt: null }],
    ]);
    const session = {
      id: sessionId,
      userId,
      expiresAt: new Date(Date.now() + 60_000),
    };
    let revoked = false;
    const tx = {
      $queryRaw: async () => [],
      refreshToken: {
        findUnique: async ({ where }) => tokens.get(where.digest),
        updateMany: async ({ where, data }) => {
          const token = tokens.get(where.digest);
          if (!token || token.usedAt) return { count: 0 };
          token.usedAt = data.usedAt;
          return { count: 1 };
        },
        create: async ({ data }) =>
          tokens.set(data.digest, { sessionId, usedAt: null }),
      },
      userSession: {
        findFirst: async () => (revoked ? null : session),
        update: async () => {
          revoked = true;
        },
      },
    };
    let pending = Promise.resolve();
    const service = testService({
      $transaction: (work) => {
        const result = pending.then(() => work(tx));
        pending = result.catch(() => {});
        return result;
      },
    });
    const first = service.refresh(rawRefresh);
    const replay = concurrent
      ? service.refresh(rawRefresh)
      : first.then(() => service.refresh(rawRefresh));
    const [created, rejected] = await Promise.allSettled([first, replay]);
    expect(created.status).toBe('fulfilled');
    expect(rejected.reason.getStatus()).toBe(401);
    expect(tokens.has(digestToken(created.value.refreshToken))).toBe(true);
    expect(revoked).toBe(true);
    await expect(
      service.refresh(created.value.refreshToken),
    ).rejects.toMatchObject({ status: 401 });
  },
);

test('expires and consumes reset tokens once and revokes sessions', async () => {
  let expiresAt = new Date(0);
  let used = false;
  const change = jest.fn();
  const invalidate = jest.fn();
  const accountToken = {
    findUnique: async () => ({ userId }),
    updateMany: async ({ where }) => {
      if (!where.digest || used || expiresAt <= where.expiresAt.gt)
        return { count: 0 };
      used = true;
      return { count: 1 };
    },
  };
  const service = testService({
    accountToken,
    $transaction: async (work) =>
      work({
        accountToken,
        $queryRaw: async () => [],
        user: { update: change },
        userSession: { updateMany: invalidate },
      }),
  });
  await expect(
    service.consumeAccountToken(resetToken, 'RESET_PASSWORD', password),
  ).rejects.toMatchObject({ status: 400 });
  expiresAt = new Date(Date.now() + 60_000);
  await service.consumeAccountToken(resetToken, 'RESET_PASSWORD', password);
  expect(change.mock.lastCall[0].data.passwordHash).toMatch(/^\$argon2id\$/);
  expect(invalidate).toHaveBeenCalledTimes(1);
  await expect(
    service.consumeAccountToken(resetToken, 'RESET_PASSWORD', password),
  ).rejects.toMatchObject({ status: 400 });
});
