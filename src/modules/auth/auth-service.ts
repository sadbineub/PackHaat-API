import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiException } from '../../common/api-errors.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import {
  Prisma,
  type AccountTokenPurpose,
} from '../../generated/prisma/client.js';
import { AccountMailer } from './account-mailer.js';
import {
  AccessTokens,
  digestToken,
  hashPassword,
  matchesPassword,
  newToken,
} from './auth-crypto.js';
import { AUTH_SETTINGS, type AuthSettings } from './auth-settings.js';

const profileSelect = {
  id: true,
  email: true,
  status: true,
  emailVerifiedAt: true,
  roles: {
    select: {
      role: {
        select: {
          code: true,
          permissions: { select: { permission: { select: { code: true } } } },
        },
      },
    },
  },
} satisfies Prisma.UserSelect;

type ProfileRow = Prisma.UserGetPayload<{ select: typeof profileSelect }>;

export interface AuthPrincipal {
  id: string;
  email: string;
  sessionId: string;
  emailVerifiedAt: Date;
  roles: string[];
  permissions: string[];
}

function isUniqueConflict(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

function invalidAccountToken(): ApiException {
  return new ApiException(
    400,
    'INVALID_ACCOUNT_TOKEN',
    'Invalid or expired token',
  );
}

export async function lockUser(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM users WHERE id = ${id} FOR UPDATE`;
}

@Injectable()
export class AuthService {
  private dummyHash?: Promise<string>;
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessTokens,
    private readonly mailer: AccountMailer,
    @Inject(AUTH_SETTINGS) private readonly settings: AuthSettings,
  ) {}

  private get db() {
    this.access.requireKey();
    if (!this.prisma.configured) throw new ServiceUnavailableException();
    return this.prisma.client;
  }

  async register(email: string, password: string): Promise<void> {
    const db = this.db;
    const passwordHash = await hashPassword(password);
    const delivery = this.accountToken(email, 'VERIFY_EMAIL');
    try {
      await db.user.create({
        data: {
          email,
          passwordHash,
          roles: { create: { role: { connect: { code: 'CUSTOMER' } } } },
          accountTokens: { create: delivery.record },
        },
        select: { id: true },
      });
    } catch (error) {
      if (isUniqueConflict(error)) return;
      throw error;
    }
    await this.deliver(delivery.message);
  }

  async login(email: string, password: string) {
    const db = this.db;
    const [user, dummy] = await Promise.all([
      db.user.findUnique({
        where: { email },
        select: {
          id: true,
          passwordHash: true,
          status: true,
          emailVerifiedAt: true,
        },
      }),
      (this.dummyHash ??= hashPassword(newToken())),
    ]);
    const encoded = user?.passwordHash ?? dummy;
    const matches = await matchesPassword(encoded, password);
    if (
      !matches ||
      !user ||
      user.status !== 'ACTIVE' ||
      !user.emailVerifiedAt
    ) {
      throw new UnauthorizedException();
    }
    const refreshToken = newToken();
    const session = await db.$transaction(async (tx) => {
      await lockUser(tx, user.id);
      const eligible = await tx.user.count({
        where: {
          id: user.id,
          status: 'ACTIVE',
          emailVerifiedAt: { not: null },
          passwordHash: user.passwordHash,
        },
      });
      if (!eligible) throw new UnauthorizedException();
      return tx.userSession.create({
        data: {
          userId: user.id,
          expiresAt: new Date(Date.now() + this.settings.refreshSeconds * 1000),
          refreshTokens: { create: { digest: digestToken(refreshToken) } },
        },
      });
    });
    return this.credentials(user.id, session, refreshToken);
  }

  async refresh(raw: string) {
    const db = this.db;
    const digest = digestToken(raw);
    const replacement = newToken();
    const updated = await db.$transaction(
      async (tx) => {
        const existing = await tx.refreshToken.findUnique({
          where: { digest },
          select: { sessionId: true },
        });
        if (!existing) return null;
        await tx.$queryRaw`SELECT id FROM user_sessions WHERE id = ${existing.sessionId} FOR UPDATE`;
        const now = new Date();
        const session = await tx.userSession.findFirst({
          where: {
            id: existing.sessionId,
            revokedAt: null,
            expiresAt: { gt: now },
            user: { status: 'ACTIVE', emailVerifiedAt: { not: null } },
          },
        });
        if (!session) return null;
        const used = await tx.refreshToken.updateMany({
          where: { digest, usedAt: null },
          data: { usedAt: now },
        });
        if (!used.count) {
          await tx.userSession.update({
            where: { id: session.id },
            data: { revokedAt: now },
          });
          return null;
        }
        await tx.refreshToken.create({
          data: { digest: digestToken(replacement), sessionId: session.id },
        });
        return session;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
    if (!updated) throw new UnauthorizedException();
    return this.credentials(updated.userId, updated, replacement);
  }

  async authenticate(raw: string): Promise<AuthPrincipal> {
    const db = this.db;
    let identity: Awaited<ReturnType<AccessTokens['read']>>;
    try {
      identity = await this.access.read(raw);
    } catch {
      throw new UnauthorizedException();
    }
    const session = await db.userSession.findFirst({
      where: {
        id: identity.sessionId,
        userId: identity.userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { user: { select: profileSelect } },
    });
    const user: ProfileRow | undefined = session?.user;
    if (!user || user.status !== 'ACTIVE' || !user.emailVerifiedAt)
      throw new UnauthorizedException();
    return {
      id: user.id,
      email: user.email,
      emailVerifiedAt: user.emailVerifiedAt,
      sessionId: identity.sessionId,
      roles: user.roles.map(({ role }) => role.code).sort(),
      permissions: [
        ...new Set(
          user.roles.flatMap(({ role }) =>
            role.permissions.map(({ permission }) => permission.code),
          ),
        ),
      ].sort(),
    };
  }

  async logout(principal: AuthPrincipal, all: boolean): Promise<void> {
    const db = this.db;
    await db.$transaction(async (tx) => {
      await lockUser(tx, principal.id);
      await tx.userSession.updateMany({
        where: {
          userId: principal.id,
          revokedAt: null,
          ...(all ? {} : { id: principal.sessionId }),
        },
        data: { revokedAt: new Date() },
      });
    });
  }

  async requestAccountToken(
    email: string,
    purpose: AccountTokenPurpose,
  ): Promise<void> {
    const db = this.db;
    const user = await db.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (!user) return;
    const delivery = this.accountToken(email, purpose);
    const created = await db.$transaction(async (tx) => {
      await lockUser(tx, user.id);
      const eligible = await tx.user.count({
        where: {
          id: user.id,
          status: 'ACTIVE',
          emailVerifiedAt: purpose === 'VERIFY_EMAIL' ? null : { not: null },
        },
      });
      if (!eligible) return false;
      await tx.accountToken.updateMany({
        where: { userId: user.id, purpose, usedAt: null },
        data: { usedAt: new Date() },
      });
      await tx.accountToken.create({
        data: { userId: user.id, ...delivery.record },
      });
      return true;
    });
    if (created) await this.deliver(delivery.message);
  }

  async consumeAccountToken(
    raw: string,
    purpose: AccountTokenPurpose,
    password?: string,
  ): Promise<void> {
    const db = this.db;
    const digest = digestToken(raw);
    const token = await db.accountToken.findUnique({
      where: { digest },
      select: { userId: true },
    });
    if (!token) throw invalidAccountToken();
    const passwordHash =
      password === undefined ? undefined : await hashPassword(password);
    await db.$transaction(async (tx) => {
      await lockUser(tx, token.userId);
      const now = new Date();
      const used = await tx.accountToken.updateMany({
        where: {
          digest,
          purpose,
          usedAt: null,
          expiresAt: { gt: now },
          user: { status: 'ACTIVE' },
        },
        data: { usedAt: now },
      });
      if (!used.count) throw invalidAccountToken();
      if (purpose === 'VERIFY_EMAIL') {
        await tx.user.update({
          where: { id: token.userId },
          data: { emailVerifiedAt: now },
        });
      } else {
        if (!passwordHash) throw invalidAccountToken();
        await tx.user.update({
          where: { id: token.userId },
          data: { passwordHash },
        });
        await tx.userSession.updateMany({
          where: { userId: token.userId, revokedAt: null },
          data: { revokedAt: now },
        });
      }
      await tx.accountToken.updateMany({
        where: { userId: token.userId, purpose, usedAt: null },
        data: { usedAt: now },
      });
    });
  }

  private accountToken(email: string, purpose: AccountTokenPurpose) {
    const token = newToken();
    const expiresAt = new Date(
      Date.now() + (purpose === 'VERIFY_EMAIL' ? 86_400_000 : 1_800_000),
    );
    return {
      record: { digest: digestToken(token), purpose, expiresAt },
      message: { email, purpose, token, expiresAt },
    };
  }

  private async deliver(
    message: Parameters<AccountMailer['deliver']>[0],
  ): Promise<void> {
    try {
      await this.mailer.deliver(message);
    } catch {
      this.logger.warn('Account email delivery failed');
    }
  }

  private async credentials(
    userId: string,
    session: { id: string; expiresAt: Date },
    refreshToken: string,
  ) {
    return {
      accessToken: await this.access.issue(userId, session.id),
      refreshToken,
      expiresAt: session.expiresAt,
    };
  }
}
