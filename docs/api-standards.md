# API standards

## Request lifecycle

Request tracing starts before Helmet, CORS, API rate limiting and body parsing. Nest then runs applicable guards, inbound interceptors and DTO pipes before the controller. The outbound interceptor wraps successful JSON. The exception filter converts failures into safe JSON. The tracing middleware records the final response status.

Validate whole body, route and query DTO classes with decorators. Whitelisting rejects undeclared fields. Map permitted properties explicitly before writing to Prisma. Use explicit transforms for numeric or Boolean parameters. For nested objects add `@ValidateNested()` and `@Type()`. Return public response DTOs with explicitly selected fields.

## Response contracts

- Successful JSON uses `{"success":true,"message":"Request successful","data":{}}`. Return an `ApiSuccess` instance to set a custom public message or attach pagination metadata.
- Errors use `{"success":false,"message":"Validation failed","errorCode":"VALIDATION_ERROR","errors":[{"field":"page","message":"Invalid value"}],"requestId":"..."}`. Field errors appear when available. Clients should branch on the code or HTTP status.
- Keep validation errors free of rejected values. Map expected domain errors with `ApiException` and a stable code. Its message and field details are public and must be safe by design. The filter maps ordinary HTTP and known Prisma exceptions without forwarding their messages or metadata.
- Both health success responses remain `{"status":"ok"}`. Readiness failures use the error envelope and `DATABASE_UNAVAILABLE`. Use `@RawResponse()` when an endpoint needs to own its success representation. HTTP 204 and Nest `StreamableFile` bypass the success envelope automatically.

## Pagination, sorting and filtering

Extend `PaginationQuery` for list endpoints. Use page 1 and limit 20 by default, with a maximum limit of 100 and page ceiling of 1,000,000. Use `offset` for Prisma `skip`, `limit` for `take`, and `metadata(total)` for `{page,limit,total,totalPages}`. An empty result has zero total pages. Count with the same authorization and filters as the list query. Consider cursor pagination when deep offsets become expensive.

Declare filter and sort parameters on each endpoint DTO with appropriate decorators, such as `@IsEnum()` or `@IsIn()`. Map public sort choices to explicit Prisma inputs and include a unique tiebreaker for stable pagination. Build database filters and projections explicitly from approved choices. Apply vendor ownership scope before the list and count queries.

## Shared data conventions

Use UTC internally and ISO 8601 UTC timestamps in public JSON, for example `2026-11-27T08:00:00.000Z`. Keep money in exact decimal types throughout calculation and serialize amounts as strings with an ISO currency code. Apply rounding at the business boundary once rules are approved. Keep constants with their owning feature or shared policy. Correlate diagnostics via the server-set `X-Request-Id` response header.
