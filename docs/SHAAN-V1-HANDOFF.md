# SHAAN V1 handoff

## What is ready

The SHAAN V1 source implementation is on `feature/shaan-v1-completion`.
Implemented modules include secure catalogue administration, raw-material and
finished-inventory history/adjustments, purchases, production, POS safeguards,
supplier payments and dues, expense reversals, financial reports, customer
metrics, and a pending/manual online checkout lifecycle.

No real business records, database reset command, environment file, Cloudinary
asset, or secret was accessed during implementation.

## Configuration names

Set values through deployment secrets; never commit them. The backend reads:

- `MONGODB_URI`
- `ACCESS_TOKEN_SECRET`, `ACCESS_TOKEN_EXPIRY`
- `REFRESH_TOKEN_SECRET`, `REFRESH_TOKEN_EXPIRY`
- `CORS_ORIGIN` (comma-separated frontend allowlist in production)
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `PORT`, `NODE_ENV`

The frontend uses `VITE_API_URL`. Production requires `CORS_ORIGIN`; local
development without an allowlist is permitted only outside production.

## Database and index notes

No destructive migration or reset is required. The application adds indexes for
supplier-payment history, a partial unique purchase/reference number, a sparse
unique expense reversal, and order payment-status queries. Apply/verify them
against a backup or staging copy before production. Do not run `resetDatabase`.

Historical orders remain readable; new fields are populated for new orders.
Historical records missing cost snapshots are reported as incomplete rather
than treated as zero cost.

## Deployment checklist

1. Back up MongoDB and verify the target is a replica set or sharded cluster.
2. Configure the variables above and restrict `CORS_ORIGIN` to actual UI URLs.
3. Apply/verify indexes in staging first.
4. Run backend `npm run typecheck`, `npm test`, and `npm run build`; run
   frontend `npm run lint` and `npm run build`.
5. Deploy and verify health/authentication from an allowed browser origin.
6. Run an isolated-data smoke test for product creation, purchase, production,
   POS, order cancellation, payment recording, and reports.

## Initial owner data entry

1. Keep the existing categories. Create each real product with owner-supplied
   photos and zero-stock 3/6/12 ml variants.
2. Set actual online prices. Do not set stock in catalogue forms.
3. Create each linked raw material with real density, supplier, and threshold.
4. Record actual on-hand material through the audited raw-material
   `OPENING_INVENTORY` adjustment with grams and cost per gram. Record existing
   bottled stock only through the finished-goods opening adjustment with bottle
   count and cost per bottle.
5. Record future bulk purchases with all additional costs, then use production
   batches for bottling. Never create ordinary product stock directly.
6. Record POS negotiated prices at checkout. Record supplier settlements in
   Payments & Dues. Reverse an expense instead of deleting or overwriting it.
7. Review report data-quality warnings before relying on profit figures.

## V1 limits and recommended follow-up

- No real payment gateway is integrated. Checkout offers cash on delivery and
  manual UPI only; staff must verify payment before setting it to paid.
- Shipping is server-owned at zero until owner pricing rules are supplied.
- Transaction/concurrency/upload rollback E2E testing requires an isolated
  MongoDB replica set and mocked Cloudinary fixture; it was not run against
  live business systems.
- Recommended next steps: CI, replica-set integration tests, Cloudinary test
  doubles, backups/restore drills, role granularity, audit exports, configured
  shipping rules, and an approved payment-gateway integration.
