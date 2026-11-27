import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApiException } from '../../common/api-errors.js';
import { ApiSuccess } from '../../common/api-response.js';
import { type PaginationQuery } from '../../common/pagination.dto.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { type Prisma } from '../../generated/prisma/client.js';
import { lockUser } from '../auth/auth-service.js';
import { type VendorDraftDto } from './vendor.dto.js';

const profile = {
  id: true,
  status: true,
  legalName: true,
  displayName: true,
  businessType: true,
  businessEmail: true,
  businessPhone: true,
  address: true,
  district: true,
  administrativeArea: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.VendorApplicationSelect;

@Injectable()
export class VendorApplications {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, query: PaginationQuery) {
    const db = this.prisma.client;
    const where = { applicantId: userId };
    const [data, total] = await db.$transaction([
      db.vendorApplication.findMany({
        where,
        select: profile,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: query.offset,
        take: query.limit,
      }),
      db.vendorApplication.count({ where }),
    ]);
    return new ApiSuccess(
      data,
      'Vendor applications retrieved',
      query.metadata(total),
    );
  }

  async detail(userId: string, id: string) {
    return this.findOwned(this.prisma.client, userId, id);
  }

  async create(userId: string, draft: VendorDraftDto) {
    return this.prisma.client.$transaction(async (tx) => {
      await this.verifyApplicant(tx, userId);
      await this.requireOpenSlot(tx, userId);
      const saved = await tx.vendorApplication.create({
        data: { ...draft, applicantId: userId, activeApplicantId: userId },
        select: profile,
      });
      await tx.vendorAuditEvent.create({
        data: {
          applicationId: saved.id,
          actorId: userId,
          resourceId: saved.id,
          resourceType: 'APPLICATION',
          action: 'CREATED',
          nextStatus: 'DRAFT',
        },
      });
      return saved;
    });
  }

  edit(userId: string, id: string, draft: VendorDraftDto) {
    return this.change(userId, id, draft);
  }

  withdraw(userId: string, id: string) {
    return this.change(userId, id);
  }

  private async change(userId: string, id: string, draft?: VendorDraftDto) {
    return this.prisma.client.$transaction(async (tx) => {
      await this.verifyApplicant(tx, userId);
      await tx.$queryRaw`SELECT id FROM vendor_applications WHERE id = ${id} AND applicant_id = ${userId} FOR UPDATE`;
      const current = await this.findOwned(tx, userId, id);
      const eligible = [
        'DRAFT',
        'CHANGES_REQUESTED',
        ...(draft ? [] : ['SUBMITTED']),
      ];
      if (!eligible.includes(current.status))
        throw new ConflictException(
          'Application state does not allow this change',
        );
      const saved = await tx.vendorApplication.update({
        where: { id },
        data: draft ?? { status: 'WITHDRAWN', activeApplicantId: null },
        select: profile,
      });
      await tx.vendorAuditEvent.create({
        data: {
          applicationId: id,
          actorId: userId,
          resourceId: id,
          resourceType: 'APPLICATION',
          action: draft ? 'EDITED' : 'WITHDRAWN',
          previousStatus: current.status,
          nextStatus: saved.status,
        },
      });
      return saved;
    });
  }

  submit(userId: string, id: string) {
    return this.prisma.client.$transaction(async (tx) => {
      const current = await this.lockOwned(tx, userId, id);
      if (!['DRAFT', 'CHANGES_REQUESTED'].includes(current.status)) {
        throw new ConflictException(
          'Application state does not allow submission',
        );
      }

      const fields = [
        'legalName',
        'displayName',
        'businessType',
        'businessEmail',
        'businessPhone',
        'address',
        'district',
        'administrativeArea',
      ] as const;
      const errors = fields
        .filter((field) => !current[field]?.trim())
        .map((field) => ({ field, message: 'Required' }));
      if (errors.length)
        throw new ApiException(
          400,
          'VALIDATION_ERROR',
          'Application details are incomplete',
          errors,
        );

      const required = new Set(['NATIONAL_ID', 'TRADE_LICENSE']);
      const rules = await tx.vendorDocumentRule.findMany({
        where: {
          businessType: { in: ['ALL', current.businessType ?? 'ALL'] },
          documentType: { enabled: true },
        },
        select: { businessType: true, requirement: true, typeCode: true },
      });
      const defaults = new Map(
        rules
          .filter((rule) => rule.businessType === 'ALL')
          .map((rule) => [rule.typeCode, rule.requirement]),
      );
      for (const rule of rules) {
        if (rule.businessType !== 'ALL')
          defaults.set(rule.typeCode, rule.requirement);
      }
      for (const [type, requirement] of defaults) {
        if (requirement === 'REQUIRED') required.add(type);
      }
      const documents = await tx.vendorDocument.findMany({
        where: { applicationId: id, typeCode: { in: [...required] } },
        orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
        select: {
          typeCode: true,
          status: true,
          storageKey: true,
          deletedAt: true,
          expiresAt: true,
        },
      });
      const now = new Date();
      for (const type of required) {
        const latest = documents.find((document) => document.typeCode === type);
        if (
          !latest?.storageKey ||
          latest.deletedAt ||
          !['PENDING', 'VERIFIED'].includes(latest.status) ||
          (latest.expiresAt && latest.expiresAt <= now)
        ) {
          throw new ApiException(
            400,
            'VENDOR_DOCUMENT_REQUIRED',
            'Required verification document is absent or invalid',
            [{ field: type, message: 'Required' }],
          );
        }
      }
      const saved = await tx.vendorApplication.update({
        where: { id },
        data: { status: 'SUBMITTED', submittedAt: now },
        select: profile,
      });
      await this.recordTransition(
        tx,
        userId,
        id,
        'SUBMITTED',
        current.status,
        saved.status,
      );
      return saved;
    });
  }

  reopen(userId: string, id: string) {
    return this.prisma.client.$transaction(async (tx) => {
      const current = await this.lockOwned(tx, userId, id);
      if (current.status !== 'REJECTED')
        throw new ConflictException(
          'Only a rejected application may be reopened',
        );
      await this.requireOpenSlot(tx, userId);
      const saved = await tx.vendorApplication.update({
        where: { id },
        data: { status: 'DRAFT', activeApplicantId: userId, submittedAt: null },
        select: profile,
      });
      await this.recordTransition(
        tx,
        userId,
        id,
        'REOPENED',
        current.status,
        saved.status,
      );
      return saved;
    });
  }

  private async recordTransition(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
    action: string,
    previousStatus: string,
    nextStatus: string,
  ) {
    await tx.vendorAuditEvent.create({
      data: {
        applicationId: id,
        actorId: userId,
        resourceId: id,
        resourceType: 'APPLICATION',
        action,
        previousStatus,
        nextStatus,
      },
    });
  }

  private async requireOpenSlot(tx: Prisma.TransactionClient, userId: string) {
    if (
      await tx.vendorApplication.count({
        where: {
          applicantId: userId,
          OR: [{ activeApplicantId: userId }, { vendor: { isNot: null } }],
        },
      })
    )
      throw new ConflictException(
        'An active application or vendor already exists',
      );
  }

  private async lockOwned(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
  ) {
    await this.verifyApplicant(tx, userId);
    await tx.$queryRaw`SELECT id FROM vendor_applications WHERE id = ${id} AND applicant_id = ${userId} FOR UPDATE`;
    return this.findOwned(tx, userId, id);
  }

  private async verifyApplicant(tx: Prisma.TransactionClient, userId: string) {
    await lockUser(tx, userId);
    if (
      !(await tx.user.count({
        where: { id: userId, status: 'ACTIVE', emailVerifiedAt: { not: null } },
      }))
    ) {
      throw new ForbiddenException('An active verified account is required');
    }
  }

  private async findOwned(
    db: Prisma.TransactionClient,
    applicantId: string,
    id: string,
  ) {
    const result = await db.vendorApplication.findFirst({
      where: { applicantId, id },
      select: profile,
    });
    if (!result) throw new NotFoundException();
    return result;
  }
}
