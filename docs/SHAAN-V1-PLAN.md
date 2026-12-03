# SHAAN V1 implementation plan

## Scope and guardrails

This plan covers the first production-ready release of SHAAN's storefront and
retail-management application. Work remains on `feature/shaan-v1-completion`.
It must not reset the database, seed invented business records, change the main
branch, expose configuration secrets, or call Cloudinary during automated
verification.

The application will retain its current React/TypeScript/Vite and
Express/TypeScript/Mongoose architecture. Monetary API values will remain
compatible numeric values, while all server calculations will use consistent
rounding and immutable transaction snapshots.

## Audit summary

The requested baseline audit completed before code changes:

- The product create transaction performs `Product.exists` and
  `Category.findById` together with `Promise.all` on one session. MongoDB does
  not support parallel operations within a transaction; those calls must be
  sequential.
- Product and standalone-variant creation accept arbitrary opening stock, and
  normal variant updates can overwrite stock without a valuation or movement.
- Product/category deletion is destructive and product image cleanup is not
  reliably awaited or compensated when a database operation fails.
- Purchases, production, POS, customer profiles, expenses, and P&L already
  have substantial backend foundations. Production needs correct finished-stock
  movement semantics and history endpoints; inventory adjustment endpoints,
  supplier-payment history, broader inventory/report endpoints, and several
  front-end workflows are incomplete.
- Checkout currently displays unsupported payment controls and does not send a
  verified payment or server-owned shipping/total contract. V1 will only offer
  an honest pending/manual checkout until a real gateway is separately
  configured.
- Frontend lint currently fails only for two `any` usages in Customer Details;
  frontend production build passes. Backend has no project scripts beyond
  `dev`/`start`, although `tsc --noEmit` passes.

## Implementation phases

### Phase 1 — transactional inventory and product safety

1. Make every operation within a transaction session sequential, beginning with
   product creation.
2. Enforce zero stock for ordinary product/variant creation and forbid direct
   stock changes through regular variant updates.
3. Add an explicit, audited stock-adjustment operation that validates reasons,
   locks against concurrent changes, prevents negative stock, and requires a
   cost valuation for incoming units.
4. Correct production finished-goods movement types/references, add production
   list/detail endpoints, and expose inventory/movement read APIs.
5. Replace unsafe hard deletion with historical-reference checks and safe
   archival behavior. Ensure failed product persistence cleans up newly
   uploaded Cloudinary assets without deleting existing assets.
6. Tighten upload validation and route-level ObjectId/query constraints.

### Phase 2 — purchasing, production, inventory and supplier dues

1. Preserve atomic landed-cost allocation and weighted-average updates.
2. Add immutable supplier-payment records, safe subsequent-payment handling,
   outstanding-balance calculations, and payment-history APIs.
3. Add inventory valuation, low-stock, raw-material, and finished-stock views.
4. Build frontend purchase create/detail, production history/create/detail,
   inventory/movement, and supplier dues/payment workflows against real APIs.

### Phase 3 — sales, online-order and CRM lifecycle completion

1. Preserve server-owned POS totals, negotiated prices, COGS, customer linkage,
   receipt data, and atomic stock deductions.
2. Define safe online checkout as a pending/manual payment method until an
   approved payment integration exists; remove fake card/UPI-success UX.
3. Add typed shipping/payment/order-snapshot contracts, safe order status and
   cancellation transitions, deduplication, restoration guards, and paginated
   admin listings.
4. Align customer revenue metrics with the documented delivered/non-refunded
   recognition policy, while retaining historical transaction snapshots.

### Phase 4 — expenses, reports, security and quality

1. Add expense correction protection and guard against capitalized inventory
   costs being entered as operating expenses.
2. Extend reports with inventory valuation, supplier balances, sales/product
   performance, expense breakdown, date ranges, and explicit data-quality
   warnings.
3. Harden CORS, authentication error handling, validation, pagination limits,
   and sensitive-field exposure.
4. Resolve lint failures, add testable pure-domain coverage and mocked external
   integration coverage where infrastructure permits.

### Phase 5 — verification and handoff

1. Run TypeScript checks, lint, builds, and tests for both apps.
2. Exercise the documented inventory/production, POS, online-order, finance,
   and failure workflows against isolated or mocked services only.
3. Record passing workflows, remaining external-service limits, migration/index
   requirements, deployment checks, and owner data-entry instructions.

## Implementation priorities

Phase 1 is underway first because incorrect stock valuation or broken
transactions can corrupt financial history. Front-end navigation is enabled
only after the backing workflow is functional. Every phase will update
`SHAAN-V1-PROGRESS.md` with actual verification rather than inferred success.

## Final implementation result

Source implementation is complete. Online revenue policy is delivered-and-paid
across reporting and customer metrics. Static checks, production builds, and
domain tests pass; only isolated MongoDB/Cloudinary end-to-end testing remains
outside this repository's available test environment.
