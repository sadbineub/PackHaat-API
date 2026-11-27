# Proposed backend architecture

Use a single deployable NestJS application and a MySQL database. Feature modules own their business rules and expose services to other modules through dependency injection. A single database lets checkout persist reservations, orders and snapshots in one transaction. This keeps concurrent stock changes consistent and avoids coordinating writes across services.

```mermaid
flowchart LR
    Client[React and future clients] --> API[Versioned NestJS REST API]
    API --> Guards[Authentication and authorization guards]
    Guards --> DTO[DTO validation]
    DTO --> Controller[Feature controller]
    Controller --> Service[Feature service]
    Service --> Prisma[Prisma]
    Prisma --> MySQL[(MySQL)]
```

Controllers handle HTTP. Services enforce permissions that depend on resource ownership and coordinate transactions across module services. Inject Prisma into services where direct queries are sufficient. Use global configuration validation, request IDs, safe error handling and explicit public response shapes. Configure CORS by origin, Helmet and rate limits. Agree on refresh transport, CSRF controls where applicable, and proxy trust before deploying browser authentication.

Plan catalog, inventory, cart, orders, payments and settlements as explicit boundaries. Inventory owns stock changes. Orders own historical line and address snapshots. Payments record collection separately from fulfillment. Scope vendor queries to authorized memberships. Use idempotency for retried checkout and future payment events.

## Version baseline

| Component | Recommendation and basis |
| --- | --- |
| Node.js | Latest supported 24.x LTS patch, at least 24.15 for the Nest CLI. Node 26 is also LTS and is installed locally, while Node 24 is explicitly listed in the Prisma 7 runtime requirements. [Node releases](https://nodejs.org/en/about/previous-releases) · [Nest CLI requirements](https://docs.nestjs.com/migration-guide) · [Prisma runtime requirements](https://docs.prisma.io/docs/orm/reference/system-requirements) |
| NestJS | Stable 12.x with matching Nest core, platform, testing and CLI/schematics majors where applicable. Use an ESM-compatible setup. [Nest 12 release](https://github.com/nestjs/nest/releases/tag/v12.6.3) · [Nest migration guide](https://docs.nestjs.com/migration-guide) |
| TypeScript | Stable 6.x with strict mode, aligned with Nest 12 schematics. Verify Jest transformer and TypeScript ESLint peer ranges before selecting exact patches. [Nest migration guide](https://docs.nestjs.com/migration-guide) |
| Prisma | Stable 7.x with aligned CLI, client and MySQL driver adapter versions. Prisma 8 is a release candidate according to the vendor's status page. [Prisma release status](https://www.prisma.io/docs/orm/release-status) · [MySQL setup](https://www.prisma.io/docs/v7/prisma-orm/add-to-existing-project/mysql) |
| MySQL | Latest patch on the 8.4 LTS line. Use the `mysql` provider and Prisma 7's `@prisma/adapter-mariadb` for connectivity. [Prisma database support](https://docs.prisma.io/docs/orm/v7/reference/supported-databases) · [MySQL release tracks](https://dev.mysql.com/doc/refman/8.4/en/mysql-releases.html) |

These are recommendations based on published compatibility. Phase 2 verifies the resolved Nest, compiler, lint and test toolchain. Phase 3 verifies the Prisma adapter against a dedicated MySQL database.
