# Requirements and proposed MVP

## Confirmed project requirements

PackHaat is a packaging marketplace for retail and wholesale buyers, suppliers, manufacturers and marketplace operators. The backend has an independent lifecycle and versioned JSON APIs for React and future clients. The stack and marketplace direction are mandated by the brief. Business rules and launch scope require approval. See the [frontend findings](frontend-integration.md) for current storefront behavior.

## Proposed first commercial release

| Area | Proposed launch scope |
| --- | --- |
| Catalog | Public category and product browsing, variant size and pack contents, images, availability, filtering and pagination. Begin with pack-based sales and a flexible way to record material and dimensions. |
| Identity and operations | Customer accounts, JWT access and rotating refresh sessions, granular authorization, and basic admin and vendor workflows. Start with operator-assisted vendor onboarding. |
| Fulfillment | Variant-level stock, validated cart and checkout, server-computed shipping and pricing, transactional reservation, customer order history, vendor suborders, fulfillment status and safe reorder. |
| Payments | Start with COD if approved. Record collection and reconcile vendor liabilities before enabling live multi-vendor sales. |
| Bulk and custom print | Keep the existing contact handoff initially. Add text-only RFQ intake if required at launch. Artwork storage and quote negotiation require a separate workflow decision. |

Propose later releases for gateway integrations, automated payouts, coupons, wishlist, reviews, vendor staff self-service, sample orders, artwork uploads, and advanced reporting. If wholesale tiers are essential for launch, move the approved rules into catalog and checkout acceptance tests before those phases.

## Decisions to approve

1. Can customers check out as guests, or must they sign in? Which contact channel should handle verification and recovery? How can guests securely recover orders if allowed?
2. Is launch open to multiple vendors or limited to PackHaat and invited sellers? Who can approve vendors and listings? Who fulfills orders?
3. Confirm the sellable unit, SKU uniqueness scope and launch packaging fields. Which variants require MOQ, maximum quantity, wholesale tiers or component-level kit inventory? Is RFQ intake required on day one?
4. Confirm BDT, tax treatment, rounding and price display. Confirm eligible COD zones, shipping rate basis, and whether delivery fees are per order or vendor shipment.
5. Confirm reservation expiry, cancellation and restock rules, partial fulfillment, return eligibility, and partial refund policy.
6. Confirm commission base and rate, COD collection ownership, reconciliation, settlement timing, and refund adjustments before accepting commercial multi-vendor orders.
