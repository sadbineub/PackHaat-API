# Frontend integration planning

Phase 1 reviewed the working tree at `C:\PackHaat` in read-only mode. React and Vite use JavaScript and JSX. No application TypeScript interfaces or API service calls were found in the inspected source. The working tree already contained local changes, including the bulk quote page.

| Screen | Observed behavior and source | Candidate API under `/api/v1` |
| --- | --- | --- |
| Home, shop, category, product detail and size guide | `src/data/products.js` supplies mock categories, images, slugs, variant sizes, pieces per pack, pack prices and stock. `ShopPage.jsx` filters on size and pack count and sorts by pack or unit price. Product detail selects a variant and number of packs. Size guide can remain static. | `GET /categories`, `GET /products`, `GET /products/:slug`. Public read. Confirm search, filters and pagination. |
| Cart and checkout | `CartContext.jsx` stores product and variant IDs and quantities in localStorage. `CheckoutPage.jsx` accepts recipient, phone, district, area, address and delivery zone. It calculates totals locally and records a demo order. | `GET /cart`, `POST /cart/items`, `PATCH /cart/items/:id`, `DELETE /cart/items/:id`, `POST /checkout/quote`, `POST /orders`. Session and ownership required, with guest behavior pending. |
| Orders and reorder | `OrdersPage.jsx` reads seeded or local history, looks up current products and adds available variants back into the local cart. | `GET /orders`, `GET /orders/:id`, optionally `POST /orders/:id/reorder`. Customer ownership. Historical totals use snapshots. Reorders use current pricing and availability. |
| Bulk quote | `BulkQuotePage.jsx` captures product type, dimensions, free-text quantity, printing, notes and contact. Artwork is previewed locally. The form generates copyable text and a configurable WhatsApp handoff. | Conditional `POST /quotations` if persistent RFQ intake is approved. Confirm authentication and permissions. |
| Delivery, returns and contact | `InfoPages.jsx` uses storefront content. `storeConfig.js` has three sample delivery zones, enabled demo COD and disabled bKash/Nagad placeholders. | Keep informational content static initially. Determine delivery eligibility and methods on the server when quoting. |

The route tree has no account, admin or vendor portal. Demo identifiers, prices, shipping fees, stock and payment flags are examples. Launching marketplace operations requires an approved operational interface or workflow.

## Example candidate contract

`GET /api/v1/products?category=mailer-boxes&page=1&limit=20` is a public request with no body. Return `success`, `message`, `data`, and pagination `meta` with `page`, `limit`, `total`, and `totalPages`. Validate the query and use HTTP 400 with `VALIDATION_ERROR` and field-level errors for inputs such as `limit=0`. Category slug above is illustrative.

For `POST /api/v1/cart/items`, propose `{"variantId":"variant-id","quantity":2}` where quantity is the number of sellable packs. Require a session authorized for the cart. Return the updated line and server-calculated cart totals. Reject unsupported quantities and unavailable variants using documented errors. Final request and response examples, authentication, permissions and query rules will be published in OpenAPI as endpoints ship.

## Authentication integration

Enable after the reviewed identity migration, seed, and account mail delivery setup. Include the deployed frontend origin in `CORS_ORIGINS`. Use HTTPS on both production hosts and deploy the browser and API on the same site. Use `credentials: 'include'` for cookie requests. The API issues a host-bound `HttpOnly`, `Secure`, `SameSite=Lax` refresh cookie in production. Development over HTTP uses an unprefixed cookie. Browser JavaScript reads the access token from JSON and holds it in memory. The refresh cookie is handled by the browser.

```js
const response = await fetch(api + '/api/v1/auth/login', {
  method: 'POST',
  credentials: 'include',
  headers: { 'Content-Type': 'application/json', 'X-PackHaat-Client': '1' },
  body: JSON.stringify({ email, password }),
});
const { data } = await response.json();
// On HTTP 200: data = { accessToken, tokenType: 'Bearer', expiresIn: 900 }
```

Send `Authorization: Bearer <accessToken>` on protected requests. Use `GET /api/v1/auth/me` to retrieve `data` containing `id`, `email`, `emailVerifiedAt`, `roles` and `permissions`. UI role checks control presentation. Server guards enforce access.

On reload or an authentication 401, call `POST /api/v1/auth/refresh` with `credentials: 'include'` and `X-PackHaat-Client: 1`. Use one in-flight refresh across concurrent requests. Coordinate browser tabs before refreshing a shared cookie. Retry an appropriate protected request once after success. A refresh 401 clears in-memory access and leads to sign-in. A 403 means the current request was forbidden. Do not retry it with token refresh.

Call `POST /api/v1/auth/logout` or `/auth/logout-all` with the bearer token, credentials and the CSRF header. On 204 clear in-memory access. If the access token has expired, refresh first so the API can authenticate the revocation request.

| Request under `/api/v1/auth` | Example body | Result |
| --- | --- | --- |
| `POST /register` | `{"email":"buyer@example.com","password":"<strong password>"}` | 202 with generic message and `data: null` |
| `POST /resend-verification`, `/forgot-password` | `{"email":"buyer@example.com"}` | Same generic 202 acceptance |
| `POST /verify-email` | `{"token":"<email ticket>"}` | 204, then allow sign-in |
| `POST /reset-password` | `{"token":"<reset ticket>","password":"<new password>"}` | 204, then sign in again |

Deliver tickets to the intended recipient through the email provider. Submit them as JSON and keep them out of browser storage, analytics and logging. If a ticket arrives in an email URL, remove it promptly from the visible URL and avoid third-party resources on that page. Keep credentials and tokens out of localStorage and sessionStorage.

## Identity contract verification

Identity and RBAC contracts were exercised against a migrated, isolated MySQL test database with an in-memory account mail adapter. The concurrent refresh check confirmed that replay can revoke the session even when a concurrent call receives a rotated cookie. Serialize refresh requests across tabs before enabling browser sessions. See [backend verification](testing.md). React integration and browser cookie checks remain separate work.

## Phase 6 vendor and shop handoff

These routes are proposed contracts for implementation after the Phase 6 schema review. The React route audit found retail shop and product listings, checkout, order history and a bulk quotation form. It found no vendor onboarding, vendor dashboard, staff, admin approval or shop management routes. The existing `/shop` is the retail catalog. New screens belong in the separate frontend project.

All paths below are relative to `/api/v1`. Protected requests use the Phase 5 bearer access token. Write bodies accept only explicitly documented properties. Use UUID parameters for private resources, lowercase normalized slugs for public shops, and standard `page`/ `limit` pagination on lists. Successful JSON is wrapped as usual. A 204 has no body. Return structured validation errors for form fields and a stable conflict code for an invalid transition or duplicate slug.

| Screen | Proposed routes | Request and access |
| --- | --- | --- |
| Become a Vendor and profile form | POST /vendor-applications; GET /vendor-applications/me; PATCH /vendor-applications/:id | Verified user creates a draft, lists own applications and updates own editable profile fields. Response includes ID, status, timestamps and allowed actions. |
| Application status and corrections | POST /vendor-applications/:id/submit; POST /vendor-applications/:id/withdraw; GET /vendor-applications/:id | Verified applicant only. Show current status, permitted transitions and applicant-visible review remarks. |
| Document upload and retrieval | POST /vendor-applications/:id/documents; GET /vendor-applications/:id/documents/:documentId/content | Multipart document type and file. Owner or explicitly authorized reviewer downloads attachment through an authenticated request. Return document metadata only. |
| Admin review | GET /admin/vendor-applications; GET /admin/vendor-applications/:id; POST /admin/vendor-applications/:id/review; POST /admin/vendor-applications/:id/approve, /reject or /request-changes | Platform permission per operation. Review actions accept controlled remarks. Approval returns vendor ID. |
| Admin document review | PATCH /admin/vendor-applications/:id/documents/:documentId | Reviewer submits decision and reason. Require an explicit document-review permission. |
| Admin vendor status | GET /admin/vendors; GET /admin/vendors/:id; PATCH /admin/vendors/:id/status | Scoped platform permission. Require status and reason for changes. |
| Vendor dashboard and settings | GET /vendors/me; PATCH /vendors/:vendorId | Verified user receives memberships, vendor summary and scoped permissions. Vendor profile updates require its scoped permission. |
| Shop management | GET and POST /vendors/:vendorId/shops; PATCH /vendors/:vendorId/shops/:shopId | Scoped access. Name, slug, profile and status changes are validated. Publication requires explicit authorization. |
| Staff management | GET /vendors/:vendorId/staff; POST /vendors/:vendorId/staff/invitations; POST /vendor-staff-invitations/accept; PATCH and DELETE /vendors/:vendorId/staff/:membershipId | Scope staff actions by vendor and permission. Accept through verified intended account with token in the request body. Role and permission controls must reflect current server grants. |
| Public shop directory | GET /shops; GET /shops/:slug | Public summary and published shop only. Exclude internal contact, status history, applicant and document fields. |

Keep document metadata and applicant data out of public responses. Avoid putting invitation tickets in storage, logs or analytics. Hide controls outside current permissions and handle server denial even if page permissions were fetched earlier. These contracts need Swagger definitions and live verification once handlers ship.


### Implemented vendor draft routes

The protected endpoints GET /vendor-applications/me (paginated), GET /vendor-applications/:id, POST /vendor-applications, PATCH /vendor-applications/:id and POST /vendor-applications/:id/withdraw are present. POST creates a draft with status 201; PATCH and withdrawal return updated applications with status 200. Create and patch accept optional legalName, displayName, businessType, businessEmail, businessPhone, address, district and administrativeArea. All other properties are rejected. Reading another user's draft returns 404. Duplicate active applications or invalid state transitions return 409. POST /vendor-applications/:id/submit validates required fields and current evidence before moving to SUBMITTED. POST /vendor-applications/:id/reopen moves a rejected application back to DRAFT if that applicant has no other active application or approved vendor. Private upload, document review, application review, publication and staff are pending.
