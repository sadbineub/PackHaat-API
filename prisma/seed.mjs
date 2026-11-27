import { isEmail } from 'class-validator';
import { existsSync } from 'node:fs';
import process, { loadEnvFile } from 'node:process';
import { URL } from 'node:url';
import { readDatabaseUrl } from '../dist/config/environment.js';
import { PrismaService } from '../dist/database/prisma/prisma.service.js';
import { hashPassword } from '../dist/modules/auth/auth-crypto.js';
import { initialRoles, RBAC } from '../dist/modules/auth/rbac-policy.js';

async function seed() {
  if (existsSync('.env')) loadEnvFile();
  const env = process.env;
  const url = readDatabaseUrl(env.DATABASE_URL);
  const allowed =
    (['development', 'test'].includes(env.NODE_ENV) &&
      env.AUTH_SEED_CONFIRM === 'yes') ||
    (env.NODE_ENV === 'production' &&
      env.AUTH_SEED_CONFIRM === 'production-bootstrap');
  if (
    !allowed ||
    !url ||
    decodeURIComponent(new URL(url).pathname.slice(1)) !==
      env.AUTH_SEED_DATABASE
  ) {
    throw new Error(
      'Seed execution requires an explicitly confirmed target database.',
    );
  }

  const email = env.BOOTSTRAP_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.BOOTSTRAP_SUPER_ADMIN_PASSWORD;
  if (
    (env.NODE_ENV === 'production' ||
      email !== undefined ||
      password !== undefined) &&
    (!email ||
      email.length > 254 ||
      !isEmail(email, { allow_utf8_local_part: false }) ||
      !password ||
      [...password].length < 15 ||
      [...password].length > 128)
  ) {
    throw new Error('Invalid bootstrap account settings.');
  }
  const passwordHash = password ? await hashPassword(password) : undefined;
  const prisma = new PrismaService(url);
  try {
    await prisma.client.$transaction(
      async (tx) => {
        // Existing roles and mappings are left alone; defaults are assigned at creation.
        for (const code of Object.values(RBAC)) {
          await tx.permission.upsert({
            where: { code },
            update: {},
            create: { code },
          });
        }
        for (const role of initialRoles) {
          await tx.role.upsert({
            where: { code: role.code },
            update: {},
            create: {
              code: role.code,
              name: role.name,
              permissions: {
                create: role.permissions.map((code) => ({
                  permission: { connect: { code } },
                })),
              },
            },
          });
        }
        if (!email || !passwordHash) return;

        await tx.$queryRaw`SELECT id FROM roles WHERE code = ${'SUPER_ADMIN'} FOR UPDATE`;
        const admins = await tx.user.findMany({
          where: { roles: { some: { role: { code: 'SUPER_ADMIN' } } } },
          select: { email: true },
        });
        if (admins.some((admin) => admin.email === email)) return;
        if (admins.length || (await tx.user.count({ where: { email } }))) {
          throw new Error(
            'Refusing to elevate an existing account or create a second bootstrap administrator.',
          );
        }
        await tx.user.create({
          data: {
            email,
            passwordHash,
            emailVerifiedAt: new Date(),
            roles: { create: { role: { connect: { code: 'SUPER_ADMIN' } } } },
          },
        });
      },
      { isolationLevel: 'ReadCommitted' },
    );
    globalThis.console.log('Authorization seed completed.');
  } finally {
    await prisma.onApplicationShutdown();
  }
}

try {
  await seed();
} catch {
  globalThis.console.error(
    'Authorization seed failed. Verify the explicit target, schema and bootstrap configuration.',
  );
  process.exitCode = 1;
}
