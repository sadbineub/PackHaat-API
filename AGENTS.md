# PackHaat API engineering instructions

- Continue the remaining phases in order under the autonomous development authorization. Review non-destructive SQL and verify the identity, isolation, contents and history of disposable test targets before applying migrations. Keep deployment and production policy approvals separate.
- Keep this backend independently deployable. Read the sibling React project only when relevant and get explicit approval before changing it.
- Use a NestJS modular monolith, strict TypeScript and Prisma with MySQL. Keep HTTP handling in controllers, business rules and transactions in services, and validate inputs with explicit DTOs. Document any unavoidable use of `any`.
- Expose versioned JSON REST APIs with OpenAPI. Enforce permissions and resource ownership. Derive prices, stock, and totals server-side and use exact decimal arithmetic for money.
- Follow the [API standards](docs/api-standards.md) and [security foundation](docs/security.md). Use explicit DTOs and query allowlists. Keep public errors and logs free of sensitive data.
- Keep secrets outside Git. Avoid destructive database operations, external paid services, commits, and pushes without explicit approval. Use a dedicated test database.
- Create feature modules when implementation starts. Introduce infrastructure only when a requirement justifies it.
- Explain phase scope, decisions, validation results, and limitations in simple Bengali. Keep source and documentation in professional English.

## Current handoff

Read [development progress](docs/development-progress.md), [the roadmap](docs/development-roadmap.md), [the business rules](docs/business-rules.md), and [blockers](docs/blockers.md). Phase 5 and Phase 6 SQL are staged under prisma/migrations. Vendor application draft, submission and reopen routes are implemented. Continue with private document intake, reviewer transitions and approval, shops, staff, and isolation tests before advancing to catalog.

The current authorization covers routine implementation, reviewed non-destructive migrations on isolated tests, disposable synthetic fixtures, and necessary free tooling. Existing development, staging or production migrations, production deploys, real financial transactions or messages, real identity documents, critical production policy changes, paid services, frontend edits and git commits or pushes require separate authorization.
