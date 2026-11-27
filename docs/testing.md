# Backend verification

## Identity verification on isolated MySQL

On 2026-11-27, the identity release candidate was verified on Node 24.15.0 and a newly initialized, loopback-only MySQL 8.0 instance. A server query confirmed the separate data directory and no other application schemas. A target query confirmed the exact schema name `packhaat_test` and zero tables before migration. The installed MySQL service was left alone.

- The reviewed SQL contains eight identity table creations and seven foreign key additions. It contains no data writes, table drops, or references to other databases.
- A temporary Prisma migration directory contained an unchanged copy of the reviewed SQL. Prisma applied `20261127000000_identity` and subsequently reported the target schema up to date. Its migration history is local to that isolated database.
- Prisma schema validation and client generation passed. Installed top-level dependency resolution, production compilation, TypeScript no-emit and ESLint passed on Node 24.
- The identity seed ran twice with identical rows for the seeded identity and RBAC records. It retained three roles, six permissions, nine role-permission grants, one bootstrap account and one user-role assignment.
- All 51 Jest tests in four suites passed, with no skips, including readiness against the isolated database.

## Live HTTP acceptance

The API used the actual Prisma/MySQL adapter. A test-only mail adapter captured account tickets in memory. HTTP tests verified customer registration, email verification before login, profile lookup, rejection of a privileged registration payload, and rejection of anonymous and unauthorized admin access. One-time verification tickets could not be reused.

A signed expired access token was rejected. Refresh rotated the cookie and reusing the old token revoked the session. Two parallel refresh requests sharing a cookie produced one 200 and one 401, and the replay invalidated the winner's session. Single-session logout preserved another session. Logout-all and password reset revoked existing sessions. A valid reset ticket worked once, and the previous password failed afterward.

The bootstrap administrator created a test role, assigned a permission and assigned the role to a customer. The customer could access the granted user list but could not list roles or suspend accounts. Assigning SUPER_ADMIN through the API failed. Administrative suspension invalidated the user's session.

The isolated instance was shut down after testing. Credentials and tickets were generated for the test run and were kept out of documents and output. The default production mail adapter still needs a delivery transport. The checks covered API cookie and authorization behavior through HTTP. A browser-backed authentication flow, production email delivery and migration against any other target require separate verification and approval.

## Phase 6 migration and application acceptance

Node 24.15.0 validated the schema, generated Prisma Client, passed production compilation, TypeScript no-emit and ESLint. In the final run, Jest reported 55 passed, zero skipped, across five suites against the isolated test environment.

Prisma reported the new isolated loopback packhaat_test schema up to date with both migrations. The recorded applied migration rows matched the two expected IDs. The identity seed remained idempotent across two runs. The HTTP checks used actual MySQL to verify concurrent draft creation (201 and 409), cross-account denial, DTO whitelisting, draft editing and withdrawal. Submission rejected missing details and evidence. A synthetic metadata fixture enabled submission and a fixture rejection enabled reopen. The checks did not exercise upload, filesystem access, reviewer approval or shop and staff endpoints. The isolated instance was shut down when the checks finished.
