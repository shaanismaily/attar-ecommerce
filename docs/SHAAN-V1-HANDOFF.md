# SHAAN V1 handoff

## What is ready

The SHAAN V1 source implementation is on `feature/shaan-v1-completion`.
Implemented modules include secure catalogue administration, raw-material and
finished-inventory history/adjustments, purchases, production, POS safeguards,
supplier payments and dues, expense reversals, financial reports, customer
metrics, and a pending/manual online checkout lifecycle.

No real business records, database reset command, environment file, Cloudinary
asset, or secret was accessed during implementation.

## Final release-audit result — 2026-12-06

Automated release verification passed on `feature/shaan-v1-completion` using
only process-local configuration, generated data, and disposable MongoDB
replica sets. The test harness never imports `src/index.ts` or loads an
environment file; it either connects directly to a generated replica-set URI
or sets a generated test-only URI before importing the app. Cloudinary uploads
and deletes are mocked in the inventory workflow.

| Check | Result |
| --- | --- |
| `frontend npm run lint` | Passed |
| `frontend npm run build` | Passed; Vite reports a non-blocking 817 kB raw / 212 kB gzip main-chunk advisory and dependency module-directive notices |
| `backend npm run typecheck` | Passed |
| `backend npm run build` | Passed |
| `backend npm test` | Passed: 10 tests; 10 passed, 0 failed, 0 skipped, 0 cancelled |
| `backend npm audit --omit=dev --audit-level=high` | Passed: 0 vulnerabilities after compatible dependency remediation |
| `frontend npm audit --omit=dev --audit-level=high` | Passed: 0 vulnerabilities after compatible dependency remediation |
| `git diff --check` | Passed |

The isolated tests exercise product creation and the original shared-session
transaction regression, mocked Cloudinary upload compensation, supplier/raw
material/purchase/production/valuation flows, POS and receipt retrieval,
online checkout/lifecycle/cancellation restock, supplier payments, expense
reversals, P&L, duplicate requests, invalid input, authorization, rollback,
and concurrent stock deductions.

### Security and compatibility fixes verified

- Storefront product queries now return published products only, escape search
  input, limit search length, and omit internal variant valuation fields.
- Public category views exclude inactive categories; the authenticated admin
  category endpoint preserves management visibility.
- Unexpected server errors now return a generic client-safe message. The
  backend no longer serves the upload staging directory.
- Refresh-token failures use a generic authentication response.
- Mongoose 9 update calls use `returnDocument: "after"`, eliminating the
  deprecated `new: true` option.
- Compatible dependency updates remediate the audit's prior critical/high
  findings; the final backend and frontend production dependency audits report
  zero known vulnerabilities.
- Frontend product mutation types match the backend `{ product, variants }`
  response, and the expense UI supports immutable reversal records with
  loading, error, and submit guards.

## Local manual acceptance testing (isolated only)

Do not point these commands at the business database, a production Cloudinary
account, or production credentials. Use a separate local MongoDB replica set
and a disposable database name such as `shaan_v1_manual`.

1. Start a local MongoDB replica set. With Docker installed, use separate
   PowerShell terminals:

   ```powershell
   docker run --rm --name shaan-v1-mongo -p 27017:27017 mongo:8.2 --replSet rs0 --bind_ip_all
   ```

   ```powershell
   docker exec shaan-v1-mongo mongosh --quiet --eval 'rs.initiate()'
   ```

2. Start the backend from `backend`. Set all variables only in that terminal,
   using locally generated test values for the placeholder secrets and a
   non-production Cloudinary test account if image-upload paths will be tried.

   ```powershell
   $env:NODE_ENV = "development"
   $env:PORT = "8000"
   $env:MONGODB_URI = "mongodb://127.0.0.1:27017/shaan_v1_manual?replicaSet=rs0"
   $env:ACCESS_TOKEN_SECRET = "<local-random-value>"
   $env:ACCESS_TOKEN_EXPIRY = "1h"
   $env:REFRESH_TOKEN_SECRET = "<different-local-random-value>"
   $env:REFRESH_TOKEN_EXPIRY = "7d"
   $env:CORS_ORIGIN = "http://127.0.0.1:5173"
   $env:CLOUDINARY_CLOUD_NAME = "<test-account-only>"
   $env:CLOUDINARY_API_KEY = "<test-account-only>"
   $env:CLOUDINARY_API_SECRET = "<test-account-only>"
   npm run dev
   ```

3. Start the frontend from `frontend` in another terminal:

   ```powershell
   $env:VITE_API_URL = "http://127.0.0.1:8000/api/v1"
   npm run dev -- --host 127.0.0.1
   ```

4. Sign up a test user through the local UI, then make only that local user an
   admin if administrative acceptance tests are needed:

   ```powershell
   mongosh "mongodb://127.0.0.1:27017/shaan_v1_manual?replicaSet=rs0" --eval 'db.users.updateOne({email:"audit-admin@example.test"}, {$set:{role:"admin"}})'
   ```

5. In the local UI, verify category/product creation, supplier/raw-material
   creation, a partial-paid purchase, production, inventory valuation, a POS
   sale and receipt, customer linkage, customer checkout/cancellation/restock,
   supplier payment, expense reversal, and P&L. Repeat the layout check at a
   mobile viewport before approving deployment.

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
- Shipping is server-owned. Staging/production now require an explicit rate,
  approved free-shipping policy (if any), and serviceable country/state rules;
  local development/test defaults are not a production shipping policy.
- Transaction/concurrency/upload rollback E2E testing requires an isolated
  MongoDB replica set and mocked Cloudinary fixture; it was not run against
  live business systems.
- Recommended next steps: CI, replica-set integration tests, Cloudinary test
  doubles, backups/restore drills, role granularity, audit exports, configured
  shipping rules, and an approved payment-gateway integration.

## Inventory-loss recognition update — 2026-12-12

Classified outgoing inventory losses now have an auditable financial path. The
only loss reasons are `DAMAGE`, `WASTAGE`, `THEFT`, and `OTHER_LOSS`; generic
`OTHER` adjustments, stocktakes, production consumption, sales, order changes,
returns, and opening inventory are not recognized as P&L losses.

- Each new classified loss captures immutable pre-adjustment weighted-average
  unit-cost and total-loss-value snapshots in the same transaction as the
  inventory deduction. A loss without a valid cost valuation is rejected.
- P&L now reports `inventoryLosses` separately from operating expenses and
  calculates net profit as gross profit less operating expenses and inventory
  losses. The expense-breakdown API/UI keeps both amounts separate to avoid
  double-counting.
- The dashboard and Reports page display inventory losses, their period count,
  and data-quality warnings.
- Historical classified losses with legacy immutable `unitCost`/`totalCost`
  snapshots remain reportable. Missing historical snapshots are never valued
  from current inventory costs: inventory losses and net profit are marked
  unavailable for that period and a warning identifies the affected records.

### Manual acceptance check

In an isolated local replica-set database only, create a finished variant with
an average unit cost of ₹15 and a raw material with a cost of ₹5/g. In Admin →
Inventory, record an outgoing `DAMAGE` adjustment of one bottle and an outgoing
`WASTAGE` adjustment of 2.8 g. The current inventory valuation should fall by
₹29. The selected-period P&L should show ₹29 Inventory losses, unchanged sales
revenue/COGS/gross profit, and net profit lower by ₹29. Confirm the separate
Inventory loss breakdown is not included in Operating expenses.

### Verification

| Check | Result |
| --- | --- |
| `backend npm run typecheck` | Passed |
| `backend npm test` | Passed: 17 tests; 17 passed, 0 failed, 0 skipped, 0 cancelled |
| `backend npm run build` | Passed |
| `frontend npm test` | Passed: 4 tests; 4 passed, 0 failed |
| `frontend npm run lint` | Passed |
| `frontend npm run build` | Passed; non-blocking Vite chunk-size and dependency module-directive advisories remain |

## Production release preparation — 2026-12-13

The feature scope is frozen. The remaining reviewed catalogue, admin workflow,
purchase/production organization, supplier reactivation, inventory layout,
and POS payment-synchronization changes are being committed with this release
preparation. Commit `503f2a26` remains in branch history and contains the
inventory-loss accounting work.

### Release safeguards added

- Production/staging now require explicit database identity and environment
  configuration (`MONGODB_DB_NAME`, matching deployment/database labels, and
  allowed MongoDB hosts); development remains compatible with `ismailyattar`.
- The API verifies replica-set/sharded-cluster transaction support, exposes
  liveness/readiness health endpoints, uses explicit CORS origins, secure
  configurable cookies, validated JWT settings, and safe error logging.
- Cloudinary uploads use a configured safe folder and allowed image formats.
  Upload staging is ignored by Git and error paths remove temporary files.
- Checkout shipping is server-owned and deployed environments require an
  explicit rate/free-shipping opt-in and country/state serviceability policy.
  V1 remains COD/manual-UPI only; payment success is never simulated.
- New products default to drafts so incomplete listings are not public.

See `docs/SHAAN-V1-DEPLOYMENT.md` for required variables, hosting, backups,
indexes, staging/production checklists, rollback, and the owner data-entry
sequence.

### Final verification — 2026-12-13

| Check | Result |
| --- | --- |
| `backend npm run typecheck` | Passed |
| `backend npm test` | Passed: 21 tests; 21 passed, 0 failed, 0 skipped, 0 cancelled |
| `backend npm run build` | Passed |
| `backend npm audit --omit=dev --audit-level=high` | Passed: 0 vulnerabilities |
| `frontend npm run lint` | Passed |
| `frontend npm test` | Passed: 4 tests; 4 passed, 0 failed, 0 skipped, 0 cancelled |
| `frontend npm run build` | Passed; non-blocking 832.82 kB chunk-size and dependency module-directive advisories remain |
| `frontend npm audit --omit=dev --audit-level=high` | Passed: 0 vulnerabilities |
| `git diff --check` | Passed |

All automated verification uses local/process-isolated configuration and
MongoMemory replica sets; it does not connect to business data or production
Cloudinary. The owner still must complete the listed deployment decisions and
checklist before authorizing a live launch.
