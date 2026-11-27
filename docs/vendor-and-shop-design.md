# Phase 6 vendor and shop design

## Scope and baseline

Phase 5 uses unified verified users, JWT access tokens, rotating opaque refresh cookies, revocable MySQL sessions, and database-driven platform RBAC. Its reviewed identity migration and repeatable seed passed on the dedicated isolated MySQL test instance. Node 24 recorded 51 Jest tests passed. Production account mail, real browser authentication and cookies, and identity migration approval on development and production each remain open. See [the test record](testing.md).

This design proposes additive persistence for Phase 6. The [review schema](migrations/phase-6-vendor-schema.prisma) includes the Phase 5 baseline and all new fields, nullability, database types, mappings, keys and indexes. The [offline SQL diff](migrations/phase-6-vendor.sql) requires that baseline and includes two explicit MySQL checks. The normal Prisma schema and migration history now include the approved Phase 6 baseline, verified on isolated MySQL. See the development progress and business rules for requirements added after this design draft.

## Entity relationships

```mermaid
erDiagram
    USER ||--o{ VENDOR_APPLICATION : submits
    USER ||--o{ VENDOR_MEMBERSHIP : joins
    USER ||--o{ VENDOR_STAFF_INVITATION : issues
    USER o|--o{ VENDOR_DOCUMENT : reviews
    USER ||--o{ VENDOR_AUDIT_EVENT : acts
    VENDOR_APPLICATION ||--o| VENDOR : produces
    VENDOR_APPLICATION ||--o{ VENDOR_DOCUMENT : contains
    VENDOR_APPLICATION o|--o{ VENDOR_AUDIT_EVENT : scopes
    VENDOR ||--o{ VENDOR_ROLE : defines
    VENDOR ||--o{ VENDOR_MEMBERSHIP : scopes
    VENDOR ||--o{ SHOP : owns
    VENDOR o|--o{ VENDOR_AUDIT_EVENT : scopes
    VENDOR_ROLE ||--o{ VENDOR_MEMBERSHIP : assigns
    VENDOR_ROLE ||--o{ VENDOR_STAFF_INVITATION : offers
    VENDOR_ROLE ||--o{ VENDOR_ROLE_PERMISSION : grants
    PERMISSION ||--o{ VENDOR_ROLE_PERMISSION : describes
    VENDOR_DOCUMENT_TYPE ||--o{ VENDOR_DOCUMENT_RULE : configures
    VENDOR_DOCUMENT_TYPE ||--o{ VENDOR_DOCUMENT : classifies
```

Invitations inherit their vendor from a composite foreign key to the vendor role. Every event has an application, a vendor, or both. A vendor's documents remain anchored to the originating application so approval cannot orphan a document or transfer it to another tenant.

| Model | Integrity and access |
| --- | --- |
| VendorApplication | UUID and applicant FK. Nullable unique active applicant slot, tied to applicant and status by SQL CHECK. Applicant/timestamp and status/timestamp support owner history and review lists. Drafts permit missing profile fields. Validate completeness on submission and approval. |
| Vendor | UUID, unique approved application FK, operational profile and status. The approved application preserves the submitted snapshot. Account status remains independent. |
| VendorRole | UUID, unique vendor/code and composite vendor/role identity. Seed role templates when the vendor is approved. |
| VendorRolePermission | Composite role/permission key. References the shared permission catalog. Scoped permission codes are filtered out of platform role grants. |
| VendorMembership | UUID, unique vendor/user, user/status index, vendor/role/status index. Composite FK prevents roles from other vendors. One role per membership, multiple permission grants per role. Preserve removed membership and event history. |
| VendorStaffInvitation | UUID, hashed unique opaque token, normalized recipient email, expiry and consumption/revocation timestamps. Composite role FK prevents cross-vendor assignment. Vendor/email and expiry indexes support replacement and expiry handling. |
| VendorDocumentType and VendorDocumentRule | Stable type code and rule key of type plus business type. Use an all-business sentinel for defaults and a business-specific rule to override defaults. Enable National ID and Trade License as required and premises/factory photos and supporting documents as optional. Establish conditional TIN, BIN and registration rules from approved criteria. |
| VendorDocument | UUID, application and type FKs, private key, MIME, size, expiry, review fields and status. Unique storage key and type/time indexes support retrieval. Clear key and retain metadata plus a deletion audit event when the approved retention policy disposes of bytes. |
| Shop | UUID, vendor FK, globally unique normalized slug, public profile fields, status and publication timestamp. Vendor/status and publication indexes support management and public discovery. Settings currently fit on the shop record. |
| VendorAuditEvent | UUID, actor, request ID, action, resource ID/type, timestamps and optional status/remarks. Timeline indexes support application, vendor and resource history. The service appends these events in the same transaction as the corresponding state change. Record restricted document reads before streaming. |

FKs on the new records restrict hard deletion. Statuses preserve business history. Deletion and anonymization of personal data need a retention process that accounts for audit and legal obligations. Shop URLs are public branding metadata only. Verification document storage references are private.

## Workflow and concurrency

| Subject | Transition and guard |
| --- | --- |
| Application | Applicant creates DRAFT, updates DRAFT or CHANGES_REQUESTED, and submits to SUBMITTED. Reviewer claims SUBMITTED as UNDER_REVIEW. UNDER_REVIEW may become CHANGES_REQUESTED, APPROVED or REJECTED. Applicant may withdraw from DRAFT, SUBMITTED or CHANGES_REQUESTED. CHANGES_REQUESTED can be corrected and resubmitted. Approved, rejected and withdrawn records are terminal. |
| Document | New upload starts PENDING. Reviewer marks VERIFIED or REJECTED. Expired evidence is ineligible even before an EXPIRED status is materialized. Corrections add a new immutable metadata record. The latest eligible submission for each required type must be verified and unexpired at approval. |
| Vendor | Approval creates ACTIVE. Authorized platform operators may move ACTIVE to INACTIVE or SUSPENDED, and reactivate INACTIVE or SUSPENDED. CLOSED is terminal and should wait for future obligations policy before exposing closure. Suspension suppresses public shops and future catalog/purchase authorization while preserving records and the customer's separate account. |
| Shop | Creation starts DRAFT. Only an active vendor with permission may activate it. ACTIVE can become INACTIVE, while platform suspension is separate from vendor edits. ARCHIVED is terminal. Public listing requires active shop, publication timestamp and active vendor. Publication is an explicit action. |
| Membership | Accepting an invitation creates ACTIVE membership. An authorized manager can suspend, reactivate or mark staff REMOVED under the same tenant. Owner transfer requires a dedicated future policy. Owner role cannot be invited or granted through generic staff operations. |

- Creation and approval acquire the applicant row before the application row. Creation rejects a second active application and checks existing approved ownership under that lock. Approval also locks the application, rechecks current state and documents, and creates the business, roles, owner membership and audit history atomically. A repeat approval returns the same vendor using the unique application FK, without duplicating the event. Document review and upload metadata changes lock the same application.
- Mutations under a vendor lock the vendor row first, then reload its status and the actor's active membership. Shop creation checks a configurable limit, initially one persisted shop per vendor, inside that transaction. The schema remains one-to-many. Reopening a shop slot after archival is an unresolved rule. The globally unique slug handles collisions across vendors.
- Staff changes and invitation consumption use the same vendor lock. Check recipient verified email, intended tenant/role, expiry and unused/revoked state, then atomically consume the invitation and write membership and audit history. Revalidate the inviter's authority and exclude OWNER from generic invitation or role assignment. Never demote, suspend or remove the last active owner. A sender cannot grant permissions outside their delegation scope.
- Later checkout and catalog modules must recheck active vendor eligibility inside their authoritative transaction. Existing order resolution and financial actions need explicit scoped exceptions in their own phases.

## Authorization and document boundary

Use the existing JWT guard and principal. Application writes require active, verified applicant identity and ownership of the application. Platform reviewer access is granted explicitly through narrow proposed permissions for application review, document access and vendor status management. Provider and admin scope changes must audit actor and resource. Global roles alone confer no membership.

For a scoped vendor route, resolve membership using authenticated user ID and requested vendor ID, verify eligibility, then check the scoped permission on the membership's role. Constrain every shop and staff query by vendor ID in the same database predicate. Default OWNER covers its own business and staff administration. MANAGER covers shop and future operational permissions by default, without staff or financial grants. SALES_EXECUTIVE and INVENTORY_MANAGER start with no Phase 6 mutation grants for unshipped domains. Use explicit vendor-prefixed ability codes in the shared Permission catalog, resolve those codes exclusively from scoped role grants, and enforce that separation on platform permission assignment paths. Generic role assignment must reject global codes for vendor roles. Access-denial tests must include a valid actor asking for another tenant's valid resource ID.

Private upload and retrieval should use an injected storage interface and a local adapter rooted outside publicly served folders, with restrictive permissions and random keys. Enforce upload limits before buffering. Allow only approved type/signature pairings and verify file structure with a suitable parser. Reject executable types, SVG, mismatched signatures and client-supplied paths. Stream authorized downloads with no-store, nosniff and attachment headers. Never serialize the storage key or ticket. Remove staged bytes on database failure and reconcile orphaned uploads. Include reviewer identity, timestamp and outcome in audit history, without document contents or identity numbers. Log denial and access metadata in a controlled audit channel. Bank and payout evidence are out of Phase 6.

## Outstanding decisions

- Approve the SQL and name the isolated MySQL target for Phase 6. Confirm whether a fresh test instance should replay Phases 5 and 6. Do not reuse a nonempty instance with unexpected data.
- Determine which business types require TIN, BIN or additional registration material, and which staff may access review documents. Allow the configurable type catalog while these conditional rules are finalized.
- Confirm exact private file formats, size limits, malware handling, retention and deletion obligations, and production storage/access review. Production onboarding remains gated by these policies.
- Confirm whether independent shop moderation is required before publication and whether archived shops free a slot.
- Configure production email delivery and settle the invitation lifetime and resend workflow before real invitations are sent. Invitation tests can use an in-memory mail adapter.

See [the proposed client contract](frontend-integration.md#phase-6-vendor-and-shop-handoff) for API coverage. After SQL approval, verify migration baseline and metadata constraints, then implement onboarding, admin review, shops, staff and documents in order. Run real-MySQL concurrency and tenant-isolation tests before marking Phase 6 verified.

