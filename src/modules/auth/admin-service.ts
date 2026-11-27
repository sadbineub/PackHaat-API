import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApiSuccess } from '../../common/api-response.js';
import type { PaginationQuery } from '../../common/pagination.dto.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import type { AccountStatus, Prisma } from '../../generated/prisma/client.js';
import { lockUser } from './auth-service.js';
import { reservedRoleCodes } from './rbac-policy.js';

const userSelect = {
  id: true,
  email: true,
  status: true,
  emailVerifiedAt: true,
  createdAt: true,
  roles: { select: { role: { select: { id: true, code: true } } } },
} satisfies Prisma.UserSelect;
const roleSelect = {
  id: true,
  code: true,
  name: true,
  permissions: { select: { permission: { select: { id: true, code: true } } } },
} satisfies Prisma.RoleSelect;

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async users(query: PaginationQuery) {
    const db = this.prisma.client;
    const [items, total] = await db.$transaction([
      db.user.findMany({
        select: userSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: query.offset,
        take: query.limit,
      }),
      db.user.count(),
    ]);
    return new ApiSuccess(items, 'Users retrieved', query.metadata(total));
  }

  async user(id: string) {
    const user = await this.prisma.client.user.findUnique({
      where: { id },
      select: userSelect,
    });
    if (!user) throw new NotFoundException();
    return user;
  }

  async status(id: string, status: AccountStatus): Promise<void> {
    await this.prisma.client.$transaction(async (tx) => {
      await this.lockMutableUser(tx, id);
      await tx.user.update({ where: { id }, data: { status } });
      if (status === 'SUSPENDED') {
        const now = new Date();
        await tx.userSession.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: now },
        });
        await tx.accountToken.updateMany({
          where: { userId: id, usedAt: null },
          data: { usedAt: now },
        });
      }
    });
  }

  async roles(query: PaginationQuery) {
    const db = this.prisma.client;
    const [items, total] = await db.$transaction([
      db.role.findMany({
        select: roleSelect,
        orderBy: { code: 'asc' },
        skip: query.offset,
        take: query.limit,
      }),
      db.role.count(),
    ]);
    return new ApiSuccess(items, 'Roles retrieved', query.metadata(total));
  }

  createRole(code: string, name: string) {
    if (reservedRoleCodes.has(code)) throw new ForbiddenException();
    return this.prisma.client.role.create({
      data: { code, name },
      select: roleSelect,
    });
  }

  async renameRole(id: string, name: string): Promise<void> {
    await this.prisma.client.$transaction(async (tx) => {
      await this.lockMutableRole(tx, id);
      await tx.role.update({ where: { id }, data: { name } });
    });
  }

  async permissions(query: PaginationQuery) {
    const db = this.prisma.client;
    const [items, total] = await db.$transaction([
      db.permission.findMany({
        select: { id: true, code: true },
        orderBy: { code: 'asc' },
        skip: query.offset,
        take: query.limit,
      }),
      db.permission.count(),
    ]);
    return new ApiSuccess(
      items,
      'Permissions retrieved',
      query.metadata(total),
    );
  }

  async assignRoles(id: string, ids: string[]): Promise<void> {
    await this.prisma.client.$transaction(async (tx) => {
      await this.lockMutableUser(tx, id);
      const roles = await tx.role.findMany({
        where: { id: { in: ids } },
        select: { id: true, code: true },
      });
      if (roles.length !== ids.length) throw new BadRequestException();
      if (
        roles.some(
          (role) =>
            role.code === 'SUPER_ADMIN' ||
            ['VENDOR', 'VENDOR_STAFF', 'SUPPORT_STAFF'].includes(role.code),
        )
      ) {
        throw new ForbiddenException();
      }
      await tx.userRole.deleteMany({
        where: { userId: id, roleId: { notIn: ids } },
      });
      if (ids.length)
        await tx.userRole.createMany({
          data: roles.map((role) => ({ userId: id, roleId: role.id })),
          skipDuplicates: true,
        });
    });
  }

  async assignPermissions(id: string, ids: string[]): Promise<void> {
    await this.prisma.client.$transaction(async (tx) => {
      await this.lockMutableRole(tx, id);
      if (
        (await tx.permission.count({ where: { id: { in: ids } } })) !==
        ids.length
      )
        throw new BadRequestException();
      await tx.rolePermission.deleteMany({
        where: { roleId: id, permissionId: { notIn: ids } },
      });
      if (ids.length)
        await tx.rolePermission.createMany({
          data: ids.map((permissionId) => ({ roleId: id, permissionId })),
          skipDuplicates: true,
        });
    });
  }

  private async lockMutableUser(
    tx: Prisma.TransactionClient,
    id: string,
  ): Promise<void> {
    await lockUser(tx, id);
    const user = await tx.user.findUnique({
      where: { id },
      select: {
        roles: {
          where: { role: { code: 'SUPER_ADMIN' } },
          select: { roleId: true },
        },
      },
    });
    if (!user) throw new NotFoundException();
    if (user.roles.length) throw new ForbiddenException();
  }

  private async lockMutableRole(
    tx: Prisma.TransactionClient,
    id: string,
  ): Promise<void> {
    await tx.$queryRaw`SELECT id FROM roles WHERE id = ${id} FOR UPDATE`;
    const role = await tx.role.findUnique({
      where: { id },
      select: { code: true },
    });
    if (!role) throw new NotFoundException();
    if (reservedRoleCodes.has(role.code)) throw new ForbiddenException();
  }
}
