# Database setup and Prisma workflow

Use Node.js 24 as described in the [README](../README.md). The project pins Prisma CLI, Client and the MySQL driver adapter to 7.10.1. MySQL 8.4 LTS is the deployment baseline. Local compatibility was exercised on MySQL Community Server 8.0.46.

## Configure an isolated development database

1. Provision a new empty MySQL database such as `packhaat_dev` with `utf8mb4` and a dedicated user. Use a separate `packhaat_test` database. In deployed environments, use distinct migration and runtime credentials and grant the runtime user only the permissions it needs.
2. Copy `.env.example` to `.env`, uncomment `DATABASE_URL` and substitute the actual credentials and database name. Percent-encode reserved characters in the URL. For remote deployments configure verified TLS for both Prisma CLI and the runtime driver.
3. Run `npm ci`, then `npm run start:dev`. The start command generates Prisma Client. Prisma CLI may need access to the official Prisma binary host on its first invocation.
4. Call `GET /api/v1/health/live` for HTTP process status and `GET /api/v1/health/ready` for database connectivity. Readiness executes a read-only `SELECT 1`. HTTP 503 indicates that configuration or connectivity is unavailable. Connectivity alone says nothing about migration status.

The API can start with an empty database URL. A supplied malformed URL causes startup to fail. Each application process owns one lazily initialized Prisma client and pool. Concurrent readiness probes share the in-flight query, and Nest closes the pool at shutdown. Runtime defaults are five connections, zero minimum idle connections, a one-second connection timeout, a two-second acquisition timeout and a two-second socket timeout. The driver accepts runtime overrides in the URL using `connectionLimit`, `minimumIdle`, `connectTimeout`, `acquireTimeout`, and `socketTimeout`. Use these overrides deliberately. Size the combined pools across API replicas and other clients against the server's connection limit. Driver pool timeouts are independent of Prisma CLI migration settings.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run prisma:validate` | Validate Prisma configuration and schema. |
| `npm run prisma:generate` | Generate the typed client into `src/generated/prisma/`. Builds, development starts and type checks also run this step. |
| `npm exec -- prisma format` | Format the Prisma schema. |
| `npm exec -- prisma migrate status` | Inspect migration status against the selected database. |
| `npm exec -- prisma migrate dev --name <name> --create-only` | Generate SQL after schema approval, using a dedicated development database and an appropriately isolated shadow database. Review the generated SQL. If Prisma requests a reset, stop and investigate drift. |
| `npm exec -- prisma migrate deploy` | Apply reviewed and committed migrations to the explicitly selected database in an approved environment. |
| `npm run db:seed` | Compile the application and run the explicit identity seed after migration approval, using the [bootstrap instructions](authentication.md#bootstrap-after-migration-approval). |

Phase 5 prepares the first identity schema and [review-only SQL](migrations/phase-5-authentication.sql). The active migration directory stays empty pending separate migration approval. Use one-shot deployment credentials and confirm the target database before running migrations. Never use an existing project database as a shadow database.

Set `PACKHAAT_TEST_DATABASE_URL` in the process environment to run the optional read-only readiness integration test as part of `npm test`. Point it at a dedicated test database. The rest of the suite runs without a database.

[Prisma MySQL connector](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/mysql) · [Prisma configuration](https://www.prisma.io/docs/orm/v7/reference/prisma-config-reference) · [Prisma seeding](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/seeding) · [Connection pool](https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/databases-connections/connection-pool)
