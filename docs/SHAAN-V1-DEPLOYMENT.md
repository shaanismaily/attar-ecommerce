# SHAAN V1 deployment runbook

This runbook prepares the frozen SHAAN V1 scope for a staged production
deployment. It does not authorize a deployment, a database reset, a data
migration that changes records, a payment simulation, or access to business
credentials.

## Release baseline

- Branch: `feature/shaan-v1-completion`
- Inventory-loss accounting is included in commit `503f2a26`.
- POS negotiated-price payment synchronization is included in the release
  worktree and regression-tested before release.
- All 17 owner manual-acceptance modules have been reported as passed.
- Online checkout remains limited to `CASH_ON_DELIVERY` and `MANUAL_UPI`.
  Creating an order always leaves payment pending until staff collect or
  manually verify it.

## Required configuration

Copy `backend/.env.example` and `frontend/.env.example` only as templates.
Keep real values in the hosting provider's secret store, not in Git, CI logs,
browser variables, or support messages.

### Backend

| Variable | Required for deployment | Notes |
| --- | --- | --- |
| `NODE_ENV` | Yes | Set to `production`. |
| `DEPLOYMENT_ENVIRONMENT` | Yes | Exactly `staging` or `production`; it cannot be silently inferred. |
| `PORT` | Hosting-dependent | The API listening port. |
| `MONGODB_URI` | Yes | MongoDB replica-set or sharded-cluster URI. Do not put it in the frontend. |
| `MONGODB_DB_NAME` | Yes | Explicit database name. Production may retain `ismailyattar`; staging must use a different name. |
| `MONGODB_DATABASE_ENVIRONMENT` | Yes | Must equal `DEPLOYMENT_ENVIRONMENT`. |
| `MONGODB_ALLOWED_HOSTS` | Yes | Comma-separated MongoDB host allowlist. The URI host must match it. |
| `MONGOOSE_AUTO_INDEX` | Yes | Use `false` after controlled index creation; see [Indexes](#indexes-and-non-destructive-changes). |
| `CORS_ORIGIN` | Yes | Comma-separated HTTPS frontend origins only, with no path or wildcard. |
| `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET` | Yes | Distinct random secrets, at least 32 characters each. |
| `ACCESS_TOKEN_EXPIRY`, `REFRESH_TOKEN_EXPIRY` | Yes | Explicit JWT lifetime values, for example `1h` and `7d`. |
| `COOKIE_SECURE` | Yes | `true` in staging and production. |
| `COOKIE_SAME_SITE` | Yes | `lax`, `strict`, or `none`. `none` requires secure cookies. |
| `COOKIE_DOMAIN` | Optional | Omit for host-only cookies; if used, provide only a domain, not a URL. |
| `TRUST_PROXY` | Hosting-dependent | `false`, `true`, or the documented proxy-hop count (1–10). |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Yes | Restricted server-side Cloudinary credentials only. |
| `CLOUDINARY_UPLOAD_FOLDER` | Yes | A safe, dedicated folder such as `shaan-v1`. |
| `SHIPPING_FLAT_RATE_PAISE` | Yes | Integer paise amount. This is calculated only by the API. |
| `SHIPPING_FREE_THRESHOLD_PAISE` | Optional | Enables a threshold rule only with the explicit opt-in below. |
| `SHIPPING_ALLOW_FREE` | Yes when a zero rate or threshold is used | Must be `true` to permit any free-shipping outcome. |
| `SHIPPING_SERVICEABLE_COUNTRIES` | Yes | Comma-separated list of country names accepted by stored addresses. |
| `SHIPPING_SERVICEABLE_STATES` | Yes | Explicit comma-separated state list, or `*` only after owner approval. |

At startup, staging/production configuration is rejected unless the MongoDB
database name, environment label, host allowlist, CORS origins, JWT values,
cookie settings, Cloudinary credentials, and shipping policy are all valid.
Staging may not use the production-compatible `ismailyattar` database name.

### Frontend

| Variable | Required | Notes |
| --- | --- | --- |
| `VITE_API_URL` | Yes for a production build | HTTPS API origin including `/api/v1`, for example `https://api.example.test/api/v1`. |

`VITE_*` values are public build-time values. Never place MongoDB, JWT,
Cloudinary, payment, or other credentials in them. The frontend fails closed at
production runtime when the API URL is missing, malformed, not HTTPS, or does
not include `/api/v1`.

## Hosting configuration

### Backend service

Use a service with persistent outbound network access to MongoDB and
Cloudinary, an HTTPS load balancer, and a process health probe.

```sh
cd backend
npm ci
npm run build
npm start
```

`npm run dev` remains the local development command and uses `tsx watch`.
`npm start` runs the compiled `dist/index.js` artifact; deploy after a
successful `npm run build`.

Configure the health probes as follows:

- Liveness: `GET /api/v1/health/live` — verifies the process can answer.
- Readiness: `GET /api/v1/health/ready` — succeeds only after the configured
  MongoDB connection is ready. Startup also rejects standalone MongoDB because
  SHAAN transactions require a replica set or sharded cluster.

The API uses explicit CORS origins and `credentials: true`. When the frontend
and API are hosted on different sites, use HTTPS on both, set the exact
frontend `CORS_ORIGIN`, and set `COOKIE_SAME_SITE=none` plus
`COOKIE_SECURE=true`. Prefer same-site subdomains where possible so browser
third-party-cookie policies do not interfere with login sessions.

### Frontend service

Build the static Vite application after setting `VITE_API_URL` in the build
environment:

```sh
cd frontend
npm ci
npm run build
```

Deploy `frontend/dist`. Netlify-compatible hosts use the committed
`frontend/public/_redirects` SPA rule. Every other static host must implement
the equivalent rewrite: serve `/index.html` for non-asset requests such as
`/admin`, `/admin/reports`, `/dashboard/orders`, and product routes. Verify a
direct open and browser refresh for each protected route after deployment.

## Shipping and payment safeguards

Shipping is server-owned. The browser no longer promises a client-calculated
tax, shipping amount, free-shipping threshold, final total, country coverage,
or delivery timing. At checkout the API:

1. Verifies the saved address is in the configured country/state service area.
2. Calculates the configured flat rate or explicitly approved free-shipping
   threshold in paise.
3. Persists the resulting shipping snapshot with the order.

Set a positive `SHIPPING_FLAT_RATE_PAISE` unless the owner deliberately
approves free shipping and sets `SHIPPING_ALLOW_FREE=true`. Do not set `*` for
states until the owner has confirmed nationwide delivery capability. An
unsupported address receives a clear checkout rejection rather than a silent
free order.

There is no online payment gateway in V1. Do not mark a customer payment as
successful from the storefront, do not add card payment controls, and do not
simulate a gateway callback. Staff alone move a COD/manual-UPI order from
pending to paid after collection or verification.

## MongoDB, transactions, and database separation

Use a replica set or sharded cluster. A standalone `mongod` is rejected at
connection time because purchases, production, stock deductions, orders, POS,
supplier payments, and inventory-loss snapshots depend on transactions.

Use separate credentials, hosts/allowlists, and database names for each
environment. A recommended convention is:

| Environment | `DEPLOYMENT_ENVIRONMENT` | Database-name policy |
| --- | --- | --- |
| Local development | `development` | Existing `ismailyattar` is supported for compatibility. |
| Isolated tests | `test` | Disposable memory-server database only. |
| Staging | `staging` | A name distinct from `ismailyattar`, with staging-only hosts. |
| Production | `production` | Explicit owner-approved production name, commonly `ismailyattar`. |

The URI's database path, when present, must match `MONGODB_DB_NAME`. The host
must appear in `MONGODB_ALLOWED_HOSTS`, and
`MONGODB_DATABASE_ENVIRONMENT` must match the service environment. These checks
are intended to make a staging/production mix-up fail before any write occurs.

### Indexes and non-destructive changes

The models define the required indexes, including unique product slugs and
variant sizes, active/default addresses, order status/reporting queries,
supplier payment history/idempotency, immutable expense reversals, inventory
movement history/loss reporting, purchases, production batches, customers,
and catalogue filters.

Before production traffic:

1. Restore a recent backup into an isolated staging target.
2. Create only missing indexes there using the model definitions or a
   controlled deployment with `MONGOOSE_AUTO_INDEX=true`.
3. Inspect index creation and query plans, then set `MONGOOSE_AUTO_INDEX=false`
   for routine production instances.
4. Repeat the same additive index creation in production during a maintenance
   window, after taking a fresh backup.

Never use `syncIndexes`, `dropDatabase`, `resetDatabase`, or a destructive
schema rewrite as part of this release. V1 changes are additive. Historical
sales/orders/movements without immutable valuation snapshots remain visible as
data-quality warnings; do not calculate or backfill their values from current
stock costs.

## Backup and restoration procedure

1. Enable provider snapshots/point-in-time recovery for the production MongoDB
   deployment and restrict backup access to nominated owners.
2. Before each release, record the application commit, deployment time, target
   database name, and backup/snapshot identifier in the change record.
3. Encrypt backups and keep restoration credentials separate from application
   runtime credentials.
4. Regularly restore a backup into a new, isolated staging database and verify
   the restored app starts, indexes are present, and inventory/report totals are
   readable.
5. A production restore requires an owner-approved incident procedure,
   a confirmed target database name, a maintenance window, and post-restore
   reconciliation. Never restore over production simply to roll back code.

If using MongoDB tooling, point `mongodump`/`mongorestore` only at an explicit
staging or approved recovery target. Do not paste production URIs into shell
history, documentation, screenshots, or tickets.

## Staging verification checklist

- [ ] Confirm staging has its own MongoDB database name, user, host allowlist,
      Cloudinary folder/credentials, and frontend/backend origins.
- [ ] Verify `GET /api/v1/health/live` and `GET /api/v1/health/ready` over
      HTTPS.
- [ ] Verify login, refresh, logout, and a protected route from the deployed
      frontend origin; inspect cookie `Secure`/`SameSite` behavior in the
      browser without logging token values.
- [ ] Directly open and refresh storefront, customer dashboard, and admin
      routes to verify the SPA rewrite.
- [ ] Confirm that an address outside configured countries/states is rejected
      and that the server, not the browser, sets shipping and final total.
- [ ] Verify COD and manual UPI remain pending until an admin records payment;
      do not simulate successful online payment.
- [ ] Re-run the 17 manual acceptance modules with isolated staging data,
      including purchase/production, POS, cancellation/restock, reports,
      inventory-loss P&L, and mobile layout checks.
- [ ] Confirm incomplete/draft products are not publicly listed and only
      deliberately published products appear on the storefront.
- [ ] Check P&L data-quality warnings for historical missing cost/loss
      snapshots before using reports for business decisions.

## Production deployment checklist

- [ ] Owner approves shipping rate, free-shipping policy, countries, and states.
- [ ] Owner provides real secret-store values; no `.env` file or credentials are
      committed.
- [ ] A current backup/snapshot exists and a restore drill has passed in staging.
- [ ] Required indexes were created non-destructively and verified.
- [ ] `CORS_ORIGIN`, `VITE_API_URL`, cookie policy, and reverse-proxy trust
      settings match the final HTTPS domains exactly.
- [ ] The configured MongoDB target passes replica-set/sharded-cluster and
      database-name validation before writes.
- [ ] Backend and frontend artifacts were built from the approved commit.
- [ ] Health probes, direct-route refresh, authentication, and one isolated
      smoke order are verified. The smoke order must remain pending; do not
      fake payment success.
- [ ] A real administrator signs in and confirms admin-only routes are not
      accessible to ordinary users.

## Initial administrator verification

Do not seed a fictional production administrator. Before opening the store,
the owner should verify an existing, approved administrator through the normal
login flow, rotate any temporary password through the supported account flow,
and confirm:

1. The account has the intended `admin` role and an ordinary customer does not.
2. The Admin Dashboard, Products, Inventory, Purchases, Production, Sales,
   Payments & Dues, Expenses, and Reports routes load after a browser refresh.
3. No JWT value appears in the browser console, rendered page, or server logs.

If no approved administrator exists, pause launch and use the organization's
approved, audited account-bootstrap process. Do not improvise a database edit
against production during deployment.

## Safe real-business data entry sequence

1. Review existing categories and products. Create new catalogue records as
   drafts; add genuine photos/details and publish only after owner review.
2. Add real suppliers and linked raw materials, including actual density,
   threshold, and supplier information.
3. Establish opening inventory exactly once per item through audited
   `OPENING_INVENTORY` adjustments: raw-material grams with cost per gram, then
   finished bottles with cost per bottle. Do not edit stock in catalogue forms.
4. Record future purchases with actual quantities, landed costs, and payment
   status. Use production batches for bottling and inventory movements.
5. Record POS negotiated prices only at sale time. Record customer linkage and
   supplier settlements through their dedicated workflows.
6. Record damage, wastage, theft, or other classified losses through outgoing
   inventory adjustments so immutable loss cost snapshots reach the P&L.
7. Reverse incorrect expenses through the immutable reversal workflow; never
   delete or overwrite historical accounting records.
8. Review low-stock, valuation, P&L, and data-quality warnings routinely.

## Rollback procedure

1. Stop new traffic or maintenance-sensitive workflows if an incident affects
   orders, stock, or payments.
2. Roll the frontend and backend back to the last verified artifact/commit;
   retain the same approved environment variables and database target.
3. Confirm liveness/readiness, CORS/authentication, and report access.
4. Do not roll back the database automatically. V1 schema/index changes are
   additive; use the approved restore procedure only if an owner authorizes a
   data recovery after assessing business impact.
5. Reconcile orders, stock movements, payments, and inventory-loss entries
   created during the incident window before reopening affected workflows.

## Remaining owner decisions before launch

1. Final production/staging domains, hosting provider, proxy-hop setting, and
   SPA rewrite configuration for the chosen frontend host.
2. Dedicated MongoDB hosts, credentials, database names, and a tested backup /
   restoration plan.
3. Exact shipping rate, any explicitly approved free-shipping rule, serviceable
   countries/states, dispatch timing, and fulfilment policy.
4. Dedicated Cloudinary folder and least-privilege server credential setup.
5. Approved initial administrator and operational staff process for COD/manual
   UPI verification.

Until those owner decisions are recorded and the deployment checklist passes,
this source branch is release-prepared but not authorized for production
deployment.
