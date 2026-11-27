# Authentication and authorization

## Release and schema review

Phase 5 adds eight identity tables in [the Prisma schema](../prisma/schema.prisma). Review the [exact proposed DDL](migrations/phase-5-authentication.sql). The DDL is an offline diff from an empty schema. It resides outside Prisma's active migration directory pending explicit approval. Review it against the selected database before staging and applying a migration. The schema covers identity only.

| Tables | Keys and lifecycle |
| --- | --- |
| `users` | Application-generated UUID stored as `CHAR(36)`, normalized unique email, Argon2id hash, active or suspended status, verification timestamp, created and updated timestamps. Status and creation time are indexed. |
| `roles`, `permissions` | UUID keys and unique codes. Role names and permissions are separate from user records. |
| `user_roles`, `role_permissions` | Composite primary keys enforce unique assignments. The reverse-side foreign keys are indexed. Cascade applies to dependent assignments when the owning entity is removed. Referenced roles or permissions are restricted where specified by the schema. |
| `user_sessions`, `refresh_tokens` | Session UUID, account foreign key, absolute expiry, revocation timestamp and created time. Refresh rows use a unique SHA-256 digest and retain the time they were consumed for replay detection. Indexes support account revocation and session expiry. |
| `account_tokens` | Shared table for email verification and password reset. The digest is the primary key. Purpose, account, expiry and consumption are checked on use. Indexes support expiry and invalidation by account and purpose. |

Auth uses UUIDs for user and session identity, an explicit change from the Phase 4 draft's proposed generic numeric identifiers. Future foreign-key columns referencing users must match the UUID type. No vendor ownership tables or business relationships are introduced.

## Tokens, roles and security

- Configure `AUTH_JWT_SECRET` through a secret manager or a private local environment file. Generate a random 32-byte base64url value with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"` on a trusted terminal. Auth returns service unavailable for credential operations if the signing key or database URL is absent. Readiness checks connectivity to MySQL independently of migration status.
- The API issues HS256 JWTs with an explicit issuer, audience, type, algorithm, subject, session ID, issuance time and expiry. Default access lifetime is 900 seconds, configurable from 60 to 900. The opaque refresh session has an absolute expiry of 604800 seconds by default, configurable from 900 to 2592000.
- Refresh consumes the old digest and creates the replacement in one transaction locked by the session row. A used token revokes that session on replay. Concurrent refresh requests can invalidate the session even if one response succeeds. Clients must serialize refreshes.
- Retain consumed refresh digests for the lifetime of their sessions. Schedule bounded cleanup of expired or revoked sessions and expired account tokens before sustained production use.
- Each protected request verifies the JWT and reads the current session, account status and permissions. Logout, password reset, suspension and authorization changes take effect on subsequent requests. Suspension also invalidates pending account tokens. A request already authorized may complete.
- Public registration grants only `CUSTOMER`. Default seed roles are `SUPER_ADMIN`, `ADMIN` and `CUSTOMER`. Admin starts with administrative read permissions. Only Super Admin, with the applicable permission, can change roles, permissions or account status. Built-in roles cannot be edited through normal admin routes, Super Admin accounts cannot be modified through them, and the API cannot assign that role. Vendor and support roles are reserved for separate workflows.
- Passwords use Argon2id with a unique salt, 19 MiB memory, two iterations and parallelism one. Registration and reset require 15–128 characters. Login, registration, recovery, refresh and other authentication POSTs share a per-IP quota of 15 per minute by default. Distributed deployment needs a shared ingress rate limit.
- The default `AccountMailer` binding accepts deliveries without sending them. A trusted provider must be wired and tested before customer onboarding or recovery is enabled. Provider implementations receive the raw ticket only at the delivery boundary. They should enqueue promptly to reduce timing differences, and must keep secrets out of logs and analytics. Tokens are single-use. Verification expires after 24 hours and reset after 30 minutes. Unverified accounts cannot sign in.

## Bootstrap after migration approval

Run `npm run db:seed` explicitly after the approved identity migration. Set `AUTH_SEED_DATABASE` to the exact target database name and `AUTH_SEED_CONFIRM=yes` for development or test. An expressly authorized production bootstrap requires a manual job with `NODE_ENV=production`, `AUTH_SEED_CONFIRM=production-bootstrap`, the exact database name and both bootstrap credentials injected as secrets. It is never a startup hook.

Supply `BOOTSTRAP_SUPER_ADMIN_EMAIL` and `BOOTSTRAP_SUPER_ADMIN_PASSWORD` together to create the initial verified administrator. Use a controlled email and a unique strong password. Existing roles, mappings, accounts and credentials are preserved on normal reruns. Bootstrap refuses to elevate an existing account or create another Super Admin when one already exists. Remove bootstrap credentials and confirmation from the environment afterward.

## Endpoints and access

Authentication and administration routes appear in development Swagger at `/docs`. For the browser examples and response contract, see [frontend authentication integration](frontend-integration.md#authentication-integration).

| Method and path under `/api/v1` | Access |
| --- | --- |
| `POST /auth/register`, `/auth/forgot-password`, `/auth/resend-verification` | Public, generic 202 |
| `POST /auth/verify-email`, `/auth/reset-password` | Public with one-time ticket, 204 |
| `POST /auth/login`, `/auth/refresh` | Public with CSRF header and the applicable credentials or cookie, 200 |
| `GET /auth/me` | Bearer access token, 200 |
| `POST /auth/logout`, `/auth/logout-all` | Bearer access token and CSRF header, 204 |
| `GET /admin/users`, `/admin/users/:id` | `users.view` |
| `PATCH /admin/users/:id/status` | Super Admin and `users.suspend` |
| `GET /admin/roles`, `/admin/permissions` | `roles.view` and `permissions.view` respectively |
| `POST /admin/roles`, `PATCH /admin/roles/:id`, `PUT /admin/users/:id/roles` | Super Admin and `roles.manage` |
| `PUT /admin/roles/:id/permissions` | Super Admin and `permissions.manage` |

Role assignment routes replace the set supplied in `{"ids":["<uuid>"]}`. Send an empty array to remove assignments where permitted. List routes support shared `page` and `limit` parameters.

## Test-only migration verification

The reviewed DDL was applied via a temporary Prisma migration directory exclusively on the isolated `packhaat_test` database. See [verification results](testing.md) for the successful MySQL-backed identity and RBAC checks. The repository migration path now includes the identity baseline for approved isolated tests. The default mail binding still needs a real transport before account onboarding or recovery is enabled in deployment.
