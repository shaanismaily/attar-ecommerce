# SHAAN V1 implementation progress

## Status: manual acceptance complete; production release preparation complete; owner deployment approval pending

## Baseline recorded before source changes

| Check | Result |
| --- | --- |
| Repository branch | `feature/shaan-v1-completion` |
| Initial Git working tree | Clean |
| Frontend lint | Failed: two `@typescript-eslint/no-explicit-any` findings in `CustomerDetails.tsx` |
| Frontend build | Passed (`tsc -b && vite build`); non-blocking Vite chunk-size advisory |
| Backend TypeScript | Passed (`npx tsc --noEmit`) |
| Automated tests | No project test scripts or test suite were present |

## Audit decisions

- The product-creation transaction's shared-session `Promise.all` is treated as
  a confirmed defect and will be made sequential.
- No other `Promise.all` inside a transaction callback was found during the
  transaction audit. All reviewed `startSession` flows close their session in a
  `finally` block.
- Product/variant stock will no longer be created or updated through ordinary
  catalogue APIs. Audited inventory operations will own quantity and valuation.
- No real data, credentials, database reset, admin accounts, or Cloudinary
  assets will be touched during this work.

## Phase checklist

- [x] Inspect frontend and backend architecture.
- [x] Audit models, controllers, services, middleware, routes, API clients,
      components, and pages.
- [x] Run safe baseline checks.
- [x] Create implementation plan and progress documentation.
- [x] Correct transaction and catalogue stock invariants.
- [x] Add/complete inventory, production, purchase-payment, and report APIs.
- [x] Complete backed admin pages and navigation.
- [x] Harden checkout/order lifecycle and CRM calculations.
- [x] Add and run meaningful automated verification.
- [x] Complete implementation and handoff documentation.

## Completed implementation

- Product creation now keeps transaction-session work sequential and compensates
  newly uploaded images when persistence fails. Product and category removal
  preserve historical records through archive behavior.
- Ordinary catalogue APIs create zero-stock variants only. Cost-aware,
  concurrency-safe opening/manual adjustments create immutable movement records
  for finished goods and raw materials.
- Production records `PRODUCTION` / `PRODUCTION_BATCH` movements and is backed
  by history/detail APIs and real admin pages.
- Purchases support multi-material landed-cost preview. Supplier payment events
  are immutable, transactional, bounded by a purchase balance, and expose
  history/dues with legacy-payment data-quality warnings.
- Checkout supports only clearly pending `CASH_ON_DELIVERY` and `MANUAL_UPI`
  methods. Server-owned pricing, zero-shipping policy, snapshots, guarded
  cancellation, and payment/status transitions replace fake payment success.
- Expenses have immutable reversing entries. Reports include P&L, sales and
  expense breakdowns, product performance, inventory valuation, and explicit
  incomplete-cost/delivered-unpaid warnings.

## Final verification — 2026-12-06

| Check | Result |
| --- | --- |
| `frontend npm run lint` | Passed |
| `frontend npm run build` | Passed; Vite retains a non-blocking 817 kB raw / 212 kB gzip main-chunk advisory and dependency module-directive notices |
| `backend npm run typecheck` | Passed |
| `backend npm run build` | Passed |
| `backend npm test` | Passed: 10 tests; 10 passed, 0 failed, 0 skipped, 0 cancelled |
| `backend npm audit --omit=dev --audit-level=high` | Passed: 0 vulnerabilities after compatible dependency remediation |
| `frontend npm audit --omit=dev --audit-level=high` | Passed: 0 vulnerabilities after compatible dependency remediation |
| `git diff --check` | Passed |

The test command includes five existing inventory-valuation/landed-cost unit
tests, four isolated commerce integration tests, and one isolated
inventory/production integration test.

## Workflow verification status

| Workflow | Status | Evidence / limitation |
| --- | --- | --- |
| Inventory and production | Verified in an isolated replica set | Product → supplier/raw material → partial-paid purchase → production → movements and valuation; mock Cloudinary upload/compensation. |
| Original transaction defect | Verified fixed | The real product route runs on an isolated replica set with a deterministic probe that fails if the prior shared-session parallel reads recur. |
| Offline POS | Verified in an isolated replica set | Negotiated pricing, receipt-read data, customer linking, COGS, stock deduction, auth, oversell rollback, and concurrent sale protection. |
| Online order | Verified in an isolated replica set | Server totals, duplicate-line aggregation, authorization, status/payment transitions, cancellation idempotence, and stock restoration. |
| Finance | Verified in an isolated replica set | Supplier partial payments/dues, overpayment rejection, immutable expense reversal, duplicate reversal protection, and P&L. |
| Failure cases | Verified in an isolated replica set | Invalid JSON, invalid order data, unauthorized/forbidden requests, duplicate product compensation, failed deductions, and concurrent deductions. |

## Release-audit hardening completed

- Public catalogue responses filter unpublished products, escape and bound
  search input, and redact internal average-cost fields from variant payloads.
- Public categories exclude inactive records; a protected admin endpoint keeps
  full category management visibility.
- The error handler redacts unexpected internal error messages, and the
  backend no longer serves the upload staging directory.
- Refresh-token failures no longer echo lower-level errors.
- Deprecated Mongoose `new: true` update options were replaced with
  `returnDocument: "after"`.
- Compatible npm audit remediation updated dependency locks; final production
  dependency audits for both applications report zero known vulnerabilities.
- Product mutation response typings were aligned with the backend contract;
  expense reversal UI now has a typed client, immutable-record guidance,
  submit guards, and distinct list/action errors.

## Remaining limitations and release gate

- The automated tests use generated `MongoMemoryReplSet` instances and mocked
  Cloudinary behavior; no production database, environment file, or external
  account was read or changed.
- Desktop browser smoke testing passed on a loopback-only Vite server with an
  intentionally unreachable local API, confirming rendering and retryable
  error state. A live mobile browser interaction could not be completed
  because the browser host was unavailable and a shared Chrome session became
  active; no login/autofill data was touched.
- A real payment gateway remains intentionally outside V1. Checkout is limited
  to pending cash-on-delivery/manual-UPI processing; the owner must configure
  the server-owned shipping policy before deployment.
- Do not declare production readiness yet: complete the documented local or
  staging manual acceptance flow, including a mobile viewport pass, verify
  target MongoDB replica-set/index/backups, and approve deployment secrets and
  CORS origins.

## Inventory-loss recognition update — 2026-12-12

- [x] Added explicit classified inventory-loss reasons for damage, wastage,
      theft, and other documented loss. Generic adjustments and operational
      stock movements remain outside loss recognition.
- [x] Recorded immutable weighted-average unit-cost and total-loss snapshots
      transactionally with finished-goods and raw-material loss deductions.
- [x] Added P&L inventory-loss totals, separate expense-breakdown reporting,
      dashboard/Reports presentation, and net-profit deduction without
      creating duplicate Expense records.
- [x] Preserved historical costs by using only existing legacy movement
      snapshots; missing historical loss snapshots return explicit warnings and
      never use current inventory costs.
- [x] Added unit and isolated replica-set integration coverage for the ₹29
      damage/wastage acceptance case, period filtering, no-double-counting,
      historical snapshots, missing-snapshot warnings, and transaction rollback.

### Verification — 2026-12-12

| Check | Result |
| --- | --- |
| `backend npm run typecheck` | Passed |
| `backend npm test` | Passed: 17 passed, 0 failed, 0 skipped, 0 cancelled |
| `backend npm run build` | Passed |
| `frontend npm test` | Passed: 4 passed, 0 failed |
| `frontend npm run lint` | Passed |
| `frontend npm run build` | Passed; Vite chunk-size/module-directive advisories are non-blocking |

## Production release preparation — 2026-12-13

- [x] Reviewed and preserved the intentional catalogue editing/multi-image,
      admin navigation, responsive catalogue scrolling, supplier reactivation,
      inventory layout, purchase/production organization, and POS payment-sync
      work. Temporary upload artifacts are not committed.
- [x] Replaced the implicit production database target with validated runtime
      configuration, while preserving local `ismailyattar` compatibility.
- [x] Added startup validation for deployed MongoDB identity/allowlists,
      replica-set transaction support, HTTPS CORS, cookie/JWT settings,
      Cloudinary credentials/foldering, and server-owned shipping policies.
- [x] Added liveness/readiness endpoints, safe error logging, upload-temp
      cleanup, SPA hosting guidance, safe environment templates, and a full
      deployment/rollback/backup runbook.
- [x] Made new product listings drafts by default and kept checkout limited to
      pending COD/manual-UPI handling.
- [x] User reported all 17 manual acceptance modules passed.

### Final verification — 2026-12-13

| Check | Result |
| --- | --- |
| Backend typecheck | Passed |
| Backend tests | 21 passed, 0 failed, 0 skipped, 0 cancelled |
| Backend build | Passed |
| Backend production dependency audit | 0 vulnerabilities |
| Frontend lint | Passed |
| Frontend tests | 4 passed, 0 failed, 0 skipped, 0 cancelled |
| Frontend build | Passed; chunk-size/module-directive advisories only |
| Frontend production dependency audit | 0 vulnerabilities |

### Owner release gate

The branch is release-prepared, not deployed. The owner must approve the
production/staging domains, MongoDB isolation and backup/restore drill,
shipping price and serviceable areas, Cloudinary service account, initial
administrator, and COD/manual-UPI operating procedure. The exact checklist is
in `docs/SHAAN-V1-DEPLOYMENT.md`.
