# PackHaat API

Independent NestJS REST backend for the PackHaat packaging marketplace. The API includes process liveness, Prisma connection management, and MySQL readiness.

## Local setup

Use Node.js 24 LTS (24.15 or newer on the 24.x line) and its bundled npm. Run `npm ci` and `npm run start:dev`. To override local defaults, copy `.env.example` to `.env` and edit the values.

| Variable          | Accepted values and defaults                                                                                                                                                                             |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`        | `development` (default), `test` or `production`                                                                                                                                                          |
| `PORT`            | TCP port 1–65535, default `3000`                                                                                                                                                                         |
| `CORS_ORIGINS`    | Comma-separated HTTP(S) origins. Defaults to `http://localhost:5173` in development and an empty list otherwise. An explicit empty value disables CORS.                                                  |
| `SWAGGER_ENABLED` | `true` or `false`. Defaults to `true` in development and `false` otherwise. Set `NODE_ENV=production` for production starts, and keep Swagger disabled unless access to the documentation is controlled. |

The process validates configuration before opening its HTTP listener. Existing process environment variables take precedence over values from `.env`.

Set `LOG_LEVEL` to `debug`, `info` (default), `warn` or `error`. Set `RATE_LIMIT_WINDOW_MS` and `RATE_LIMIT_MAX` for the API quota (default 60,000 ms and 120 requests). Set `BODY_LIMIT_BYTES` for the JSON and form body limit (default 102,400 bytes).

The application uses the Express adapter, Helmet headers, explicit CORS origins and a global validation pipe for decorated request DTOs. Jest exercises the compiled ESM application over HTTP. Its test command enables Node's experimental VM modules support for Jest ESM loading.

- Liveness: `GET http://localhost:3000/api/v1/health/live` returns HTTP 200 and `{"status":"ok"}` once the API serves requests.
- Readiness: `GET http://localhost:3000/api/v1/health/ready` returns HTTP 200 when MySQL answers a query and HTTP 503 when it cannot.
- Swagger UI: `http://localhost:3000/docs` when enabled.
- OpenAPI JSON: `http://localhost:3000/docs/openapi.json` when enabled.

## Checks and build

| Command                | Purpose                                           |
| ---------------------- | ------------------------------------------------- |
| `npm run type-check`   | Check strict TypeScript without emitting files    |
| `npm run lint`         | Run ESLint                                        |
| `npm run format:check` | Check Prettier formatting                         |
| `npm test`             | Compile and run Jest configuration and HTTP tests |
| `npm run build`        | Compile runtime code to `dist/`                   |
| `npm start`            | Run the compiled API                              |

## Planning documents

- [Requirements and proposed MVP](docs/requirements.md)
- [Architecture and version baseline](docs/architecture.md)
- [Frontend findings and API mapping](docs/frontend-integration.md)
- [Conceptual database design](docs/database-design.md)
- [Database setup and Prisma commands](docs/database-setup.md)
- [API standards](docs/api-standards.md)
- [Security foundation](docs/security.md)
- [Authentication, schema review and bootstrap](docs/authentication.md)
- [Development roadmap](docs/development-roadmap.md)
- [Phase 6 vendor and shop design](docs/vendor-and-shop-design.md)
- [Repository instructions](AGENTS.md)
