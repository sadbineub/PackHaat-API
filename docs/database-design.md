# Proposed business schema review

This ERD is an approval draft structured around the Phase 1 MVP proposal. Its entities, cardinalities and business policies are proposed. Phase 5 separately defines the [identity models and review-only DDL](authentication.md#release-and-schema-review). Identity UUIDs in that proposal supersede the general draft numeric identifier for user foreign keys.

## Confirmed requirements and assumptions

Confirmed by the project brief: independent marketplace backend, MySQL and Prisma, multiple vendors with isolation, exact financial arithmetic, consistent historical orders, and server-controlled stock and totals. Proposed launch assumptions: signed-in buyers, invited vendors, pack-based quantities, BDT, COD, one vendor suborder per parent order and vendor, and optional bulk price tiers. Commission assessment and eventual settlement need a separate policy approval before implementation. The complete MVP policy decisions remain in [requirements](requirements.md).

```mermaid
erDiagram
    USER ||--o{ SESSION : holds
    USER ||--o{ USER_ROLE : receives
    ROLE ||--o{ USER_ROLE : grants
    ROLE ||--o{ ROLE_PERMISSION : contains
    PERMISSION ||--o{ ROLE_PERMISSION : defines
    USER ||--o{ VENDOR_MEMBERSHIP : joins
    VENDOR ||--o{ VENDOR_MEMBERSHIP : authorizes
    VENDOR_MEMBERSHIP ||--o{ VENDOR_MEMBERSHIP_ROLE : receives
    ROLE ||--o{ VENDOR_MEMBERSHIP_ROLE : grants
    VENDOR ||--o{ SHOP : operates
    SHOP ||--o{ PRODUCT : lists
    CATEGORY o|--o{ CATEGORY : contains
    CATEGORY ||--o{ PRODUCT : groups
    PRODUCT ||--|{ VARIANT : offers
    PRODUCT ||--o{ PRODUCT_IMAGE : shows
    VARIANT ||--o{ VARIANT_ATTRIBUTE : describes
    VARIANT ||--o{ BULK_PRICE_TIER : prices
    ATTRIBUTE ||--o{ VARIANT_ATTRIBUTE : defines
    VARIANT ||--|| STOCK : tracks
    VARIANT ||--o{ STOCK_MOVEMENT : records
    VARIANT ||--o{ RESERVATION : allocates
    USER ||--o| CART : owns
    CART ||--o{ CART_LINE : contains
    VARIANT ||--o{ CART_LINE : selects
    USER ||--o{ CUSTOMER_ORDER : places
    CUSTOMER_ORDER ||--|{ VENDOR_ORDER : splits
    CUSTOMER_ORDER ||--|{ ORDER_ADDRESS_SNAPSHOT : preserves
    VENDOR ||--o{ VENDOR_ORDER : fulfills
    VENDOR_ORDER ||--|{ ORDER_LINE : contains
    VARIANT ||--o{ ORDER_LINE : references
    ORDER_LINE ||--o{ RESERVATION : links
    VENDOR_ORDER ||--o{ ORDER_STATUS_EVENT : records
    VENDOR_ORDER ||--o{ SHIPMENT : ships
    CUSTOMER_ORDER ||--o{ PAYMENT_RECORD : records
    PAYMENT_RECORD ||--o{ PAYMENT_ALLOCATION : allocates
    VENDOR_ORDER ||--o{ PAYMENT_ALLOCATION : reconciles
    PAYMENT_ALLOCATION ||--o{ COMMISSION_ENTRY : assesses
    SHIPPING_ZONE ||--o{ SHIPPING_RATE : prices
```

## Proposed tables and columns

Entity IDs and matching foreign keys below use a proposed `BIGINT UNSIGNED` internal identifier. Public API IDs should be strings. Use `DATETIME(3)` in UTC for timestamps and bounded `VARCHAR` for identifiers and labels. Amounts use `DECIMAL(19,2)` initially. Preserve precise rates separately, for example `DECIMAL(9,6)` as a fraction. Every FK must index a matching PK or unique key on the target. Secondary indexes on the referring side should support the actual query shape.

| Table | Responsibility and important columns |
| --- | --- |
| `user`, `session` | Account identity and refresh session. `user.id` is the PK. Proposed unique normalized login key and credential hash. `session.id` is the PK, `user_id` the FK, and token digest, expiry and revocation support rotation. Index session lookup by user and expiry. |
| `role`, `permission`, `user_role`, `role_permission` | Authorization configuration. Role and permission codes are unique. Assignment tables use composite PKs formed from their two FKs. |
| `vendor`, `vendor_membership`, `vendor_membership_role`, `shop` | Vendor records, active users, vendor grants and storefronts. Membership has FKs to user and vendor and unique `(vendor_id, user_id)`. Membership role joins membership to role with a composite PK. Shop references vendor. Proposed globally unique shop slug. |
| `category`, `product`, `product_image` | Category tree, vendor catalog and ordered images. Category has nullable parent FK and unique slug. Product references shop and category. Image references product and stores an object reference and display position. |
| `variant`, `attribute`, `variant_attribute` | Sellable SKU and product-specific measurements. Variant references product and carries pack size, minimum order packs, optional maximum packs, price and availability. Attribute has a unique code. The association has a composite PK and typed value or measurement unit as approved. |
| `bulk_price_tier` | Optional per-variant pricing. FK `variant_id`, threshold `min_quantity` in packs, and exact unit price. Unique `(variant_id, min_quantity)`. |
| `stock`, `stock_movement`, `reservation` | Stock uses variant FK as PK with nonnegative on-hand and reserved quantities. Movement stores a signed delta and source reference. Reservation references variant and order line, stores positive quantity, status and expiry. Index pending expiry, and make each reservation operation retry-safe. |
| `cart`, `cart_line` | Active cart and selected packs. Cart references user with a proposed unique owner. Line references cart and variant with unique composite key and positive quantity. |
| `customer_order`, `vendor_order`, `order_line`, `order_address_snapshot` | Parent and per-vendor orders, line and address snapshots. Vendor order references parent and vendor. Line references suborder and variant. Snapshot addresses reference the parent and are keyed by address purpose. Store currency, pricing, tax and shipping snapshots in the relevant order and line records. |
| `order_status_event`, `shipment`, `shipping_zone`, `shipping_rate` | Order event history, fulfillment and delivery fee configuration. Event and shipment reference vendor order. Rate references zone and holds amount and effective period. Record the charged shipping amount on the order. |
| `payment_record`, `payment_allocation`, `commission_entry` | Parent order payment or COD collection record, allocations to suborders, and proposed commission accrual or reversal. Allocation references payment and vendor order from the same parent order. Commission entry references allocation and snapshots assessed base, rate and signed commission amount. |

## Transaction and financial rules for review

- Validate MOQ and optional maximum in sellable packs. If tiers are approved, pick the highest threshold at or below the requested quantity. Require positive thresholds and prices and document whether MOQ applies per variant or per cart. Snapshot the applied price at checkout.
- Reserve stock with an atomic conditional update that checks available quantity, in the same transaction that creates the order and reservations. Acquire stock rows in a consistent variant order, use expiry indexes, and make release and fulfillment idempotent. Append movements with auditable reasons.
- Group checkout lines by vendor. Create one customer order and one suborder per vendor in the transaction. Enforce scoped idempotency and snapshot checkout prices, currency, amounts and shipping terms. Validate that every selected variant belongs to the vendor on its suborder.
- Ensure allocations belong to the payment's parent order and reconcile to the collected amount. Use matching currency, unique operation identifiers and transactions for allocations and commission entries. Record corrections as compensating entries and preserve the original amount and rate. Policy for commission base, rounding, refunds and settlement remains pending.
- Restrict deletion of orders, variants referenced by history and financial entries. Retire catalog entities by status. Apply explicit retention to transient sessions and carts. For personal data, use approved retention and anonymization procedures that preserve accounting records.

## Relationships and boundaries

- Identity stores accounts, refresh sessions and platform roles. Vendor membership joins a user to a vendor and carries vendor-scoped roles. Keep account checkout as the draft assumption and revisit customer and cart ownership if guest checkout is approved.
- A shop lists products with sellable variants. Stock and selling quantities are in packs under the proposed MVP. Pack size, measurement units and attributes describe the contents. Kits use their own stock unless component-level inventory is approved.
- A cart is editable. Checkout calculates prices and shipping server-side, creates a parent order plus vendor orders, and reserves stock in one transaction. Immutable order lines and address snapshots preserve historical data. Reorder starts from current offers and availability. Status history and shipments belong to the fulfilling vendor order.
- Payment records track proposed COD collection separately from fulfillment. Allocations link collection to vendor orders so amounts can be reconciled before payout. Commission and settlement entities depend on approval of the financial policy. RFQ stays in the existing contact channel under the launch proposal.

## Constraints, indexes and money

| Area | Proposed constraint or index and purpose |
| --- | --- |
| Identity and tenancy | Unique normalized login identifier once the sign-in channel is selected, composite unique `(vendorId, userId)` for membership, and unique pairs on role assignment tables. |
| Catalog and cart | Unique storefront slug if product routes retain global slugs. Confirm SKU uniqueness scope. Unique `(cartId, variantId)` prevents duplicate lines. Index published category and sort columns with the product ID as a stable pagination tiebreaker. |
| Orders and fulfillment | Unique `(customerOrderId, vendorId)` for the proposed one-suborder-per-vendor rule. Index `(vendorId, status, createdAt, id)` and `(customerId, createdAt, id)` for common lists. Unique checkout idempotency key within the customer or verified session scope. |
| Inventory | Unique stock row per variant, positive quantities, and reserved stock between zero and on-hand stock. Index `(status, expiresAt)` for reservation expiry. Use a conditional stock update inside the checkout transaction and test concurrent overselling and retry behavior against MySQL. |
| Payments | Unique payment operation reference within its provider or COD channel where applicable. Preserve order, payment and fulfillment history through restricted deletion. Cascade only disposable child records when the deletion semantics are approved. |

Use MySQL `DECIMAL` and Prisma `Decimal` for prices, totals, taxes and payment amounts, with an ISO currency code on orders and payments. A proposed BDT total type is `DECIMAL(19,2)`, subject to approved range, tax, rounding and display rules. Keep extra precision for rates until calculating the rounded payable amount. Send monetary values as strings in JSON to preserve exactness. Store UTC timestamps, and snapshot item description, pack quantity, prices, discounts, tax, currency and addresses when placing the order.

## Vendor data isolation

Derive vendor scope from the authenticated user's active membership. Apply that scope to every vendor read and write, including queries by order or product ID. Vendor order lines, shipments and status updates inherit their scope through the vendor order. Use composite foreign keys matching vendor scope where tenant-owned records carry redundant vendor IDs. Admin privileges require independent permission checks. Test that a vendor cannot read, update or attach records belonging to another vendor.

Before implementation, confirm account versus guest checkout, shop cardinality, SKU rules, MOQ and pricing tiers, BDT and rounding rules, COD and shipping, stock expiry and the minimum reconciliation policy. See [requirements](requirements.md).
