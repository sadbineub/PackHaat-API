# Development roadmap

| Phase | Scope and exit check |
| --- | --- |
| 1. Planning | Inspect both workspaces, confirm the proposed stack against official docs, record frontend findings and capture open decisions. Review the proposal with the owner. |
| 2. API setup | After approval, scaffold NestJS, configure strict TypeScript, Jest, ESLint, Prettier and environment validation, add Git ignores, API versioning, CORS, Swagger and liveness. Verify dependencies, build, type checking, lint and HTTP smoke tests. |
| 3. Database foundation | Configure Prisma 7 and MySQL, connection lifecycle, readiness, migration and seed workflow. Obtain approval before business schema changes. Verify against a dedicated development or test database. |
| 4. API conventions | Implement shared validation, error and response conventions, pagination, tracing and safe logging. Test public HTTP contracts. |
| 5. Identity and RBAC | Implement approved customer registration, login, sessions, token rotation, roles and permissions. Test denial and revocation. |
| 6. Vendors and shops | Implement approved onboarding, membership and ownership. Test cross-vendor access denial. |
| 7. Catalog | Implement approved categories, products, variants and packaging attributes, then listing, moderation and pricing. Test filtering and pack-based pricing. |
| 8. Inventory | Implement movements and reservation, expiry and release. Verify concurrent updates on MySQL. |
| 9. Cart and checkout | Validate cart quantities, price and delivery on the server. Test pricing and checkout eligibility. |
| 10. Orders | Create orders and vendor suborders, snapshots and status transitions. Test retries, splitting and cancellation. |
| 11. Payments and finance | Implement approved COD and reconciliation, commission, settlements and refunds. Select providers before implementing gateway integrations. Test idempotency and accounting adjustments. |
| 12. Other modules | Add approved RFQ, notifications, audit views and other operational features as needed. Capture sensitive actions in the phase that introduces them. |
| 13. Frontend integration | Publish endpoint contracts, then verify flows with React after frontend authorization. |
| 14. Hardening | Review access controls, load test, measure query performance and address bottlenecks. |
| 15. Deployment | Approve targets and verify HTTPS, operational logging, backup and recovery, and rollback before going live. |

Update API standards, security, deployment, and architecture decision records as their implementation begins. Run relevant checks after each implementation phase and record actual results.

## Execution status

| Phase | Status | Evidence or next gate |
| --- | --- | --- |
| 1. Planning | IMPLEMENTED | Requirements, architecture, schema draft, and storefront mapping exist. Commercial policy decisions remain open. |
| 2. API setup | VERIFIED | Compiled-runtime HTTP tests cover versioning, health and Swagger. |
| 3. Database foundation | VERIFIED | Readiness and failure behavior passed, including the live isolated MySQL check. |
| 4. API conventions | VERIFIED | Compiled-runtime contract tests cover validation, response envelopes, pagination, tracing, and throttling. |
| 5. Identity and RBAC | VERIFIED | Node 24, reviewed migration, two seed runs, and HTTP acceptance passed on isolated MySQL. Live email delivery and deployment migration approval remain open. |
| 6. Vendors and shops | IN_PROGRESS | Phase 6.2 SQL applied on a new isolated test target. Phase 6.3 draft management is in progress. |
| 7. Catalog | NOT_STARTED | Confirm vendor/shop ownership, sellable unit, SKU scope and publication policy. |
| 8. Inventory | NOT_STARTED | Confirm the stock and reservation lifecycle. |
| 9. Cart and checkout | NOT_STARTED | Confirm guest access, shipping, tax and checkout policy. |
| 10. Orders | NOT_STARTED | Confirm lifecycle, cancellation, returns, and allocation rules. |
| 11. Payments and finance | NOT_STARTED | Confirm collection, commission, settlement and refund policy. |
| 12. Other modules | NOT_STARTED | Confirm the launch scope and provider requirements. |
| 13. Frontend integration | IN_PROGRESS | Identity HTTP contracts verified with MySQL. Separate React integration and browser cookie verification remain pending. |
| 14. Hardening | NOT_STARTED | Requires real workflows and measured baselines. |
| 15. Deployment | NOT_STARTED | Requires deployment target and production approval. |

### Phase 5 verification and release handoff

The reviewed identity SQL was approved exclusively for an isolated MySQL database named `packhaat_test`. Prisma deployed it from a temporary migration directory using a separate process-only configuration. The review SQL is retained for reference and the authorized identity baseline is now staged in the regular Prisma migration path. See [testing results](testing.md) for evidence, coverage, and release limitations.

Before deploying identity elsewhere, approve that database and its migration history separately. Configure actual account mail delivery and complete frontend authentication and browser cookie verification using the [identity contract](frontend-integration.md#authentication-integration).

### Phase 6 implementation checkpoints

| Sub-phase | Status |
| --- | --- |
| 6.1 Requirements and database design | IMPLEMENTED. Review schema validated with Prisma, additive SQL generated offline, ERD and authorization design drafted. |
| 6.2 Migration review and isolated MySQL migration | VERIFIED on a new isolated packhaat_test, with the identity baseline applied first. |
| 6.3 Application management | IN_PROGRESS. Draft create, list, detail, edit, withdrawal, submit and reopen implemented. Private intake and reviewer-driven correction remain. |
| 6.4 Admin review and approval | NOT_STARTED. |
| 6.5 Shop management | NOT_STARTED. |
| 6.6 Staff and scoped authorization | NOT_STARTED. |
| 6.7 Documents and private storage | NOT_STARTED. |
| 6.8 Security tests and frontend handoff | IN_PROGRESS. Proposed frontend contracts documented. Endpoint and concurrency verification pending. |

See [Phase 6 design](vendor-and-shop-design.md) for the approved direction and unresolved operational and privacy decisions. The [migration SQL](migrations/phase-6-vendor.sql) was applied to an isolated test target. Existing environments need separate approval.
