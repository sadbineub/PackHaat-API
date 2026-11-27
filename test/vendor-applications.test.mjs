import { describe, expect, jest, test } from '@jest/globals';
import { VendorApplications } from '../dist/modules/vendors/vendor-applications.js';

const userId = 'ad2c388f-e4c1-4820-925c-affb9492a932';
const id = 'b8365fc5-3e44-45c9-887f-043a45bd7ac0';
const draft = {
  id,
  status: 'DRAFT',
  legalName: 'Synthetic Packaging',
  displayName: 'Packaging',
  businessType: 'MANUFACTURER',
  businessEmail: 'test@example.test',
  businessPhone: '00000000000',
  address: 'Synthetic address',
  district: 'Test district',
  administrativeArea: 'Test area',
};

function fixture({
  current = draft,
  rules = [],
  documents = [],
  count = 0,
} = {}) {
  const tx = {
    $queryRaw: jest.fn(async () => []),
    user: { count: jest.fn(async () => 1) },
    vendorApplication: {
      count: jest.fn(async () => count),
      findFirst: jest.fn(async () => current),
      update: jest.fn(async ({ data }) => ({ id, ...data })),
    },
    vendorDocumentRule: { findMany: jest.fn(async () => rules) },
    vendorDocument: { findMany: jest.fn(async () => documents) },
    vendorAuditEvent: { create: jest.fn(async () => ({})) },
  };
  const service = new VendorApplications({
    client: { $transaction: async (work) => work(tx) },
  });
  return { service, tx };
}

function document(typeCode, overrides = {}) {
  return {
    typeCode,
    storageKey: 'synthetic-key',
    status: 'PENDING',
    ...overrides,
  };
}

describe('vendor application transitions', () => {
  test('submits complete drafts with current required documents and writes audit history', async () => {
    const { service, tx } = fixture({
      documents: [document('NATIONAL_ID'), document('TRADE_LICENSE')],
      rules: [
        { businessType: 'ALL', typeCode: 'TIN', requirement: 'REQUIRED' },
        {
          businessType: 'MANUFACTURER',
          typeCode: 'TIN',
          requirement: 'OPTIONAL',
        },
      ],
    });
    await expect(service.submit(userId, id)).resolves.toMatchObject({
      status: 'SUBMITTED',
    });
    expect(tx.vendorAuditEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        actorId: userId,
        applicationId: id,
        previousStatus: 'DRAFT',
        nextStatus: 'SUBMITTED',
      }),
    });
  });

  test('rejects outdated evidence even when an earlier submission was verified', async () => {
    const { service, tx } = fixture({
      documents: [
        document('NATIONAL_ID', { status: 'REJECTED' }),
        document('NATIONAL_ID', { status: 'VERIFIED' }),
        document('TRADE_LICENSE'),
      ],
    });
    await expect(service.submit(userId, id)).rejects.toMatchObject({
      errorCode: 'VENDOR_DOCUMENT_REQUIRED',
    });
    expect(tx.vendorApplication.update).not.toHaveBeenCalled();
  });

  test('reopens a rejected application and restores its active slot', async () => {
    const { service } = fixture({ current: { ...draft, status: 'REJECTED' } });
    await expect(service.reopen(userId, id)).resolves.toMatchObject({
      status: 'DRAFT',
      activeApplicantId: userId,
    });
  });

  test('a rejected application cannot reopen alongside another active application', async () => {
    const { service, tx } = fixture({
      current: { ...draft, status: 'REJECTED' },
      count: 1,
    });
    await expect(service.reopen(userId, id)).rejects.toThrow(
      'An active application or vendor already exists',
    );
    expect(tx.vendorApplication.update).not.toHaveBeenCalled();
  });
});
