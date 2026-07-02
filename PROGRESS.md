# SafeCartKids API Key Infrastructure — Progress Log

## Architecture note (read this first)

There are **two separate credential systems** in play. Do not conflate them:

1. **Rainforest API key** — SafeCartKids' own credential for pulling Amazon
   product data from Traject Data's Rainforest API. Lives server-side only,
   used by SafeCartKids' backend when it calls Rainforest. Not part of this
   project's scope and not touched by any code here.
2. **SafeCartKids `sck_*` API keys** (this project) — keys SafeCartKids issues
   to *its own* customers/developer accounts so they can call SafeCartKids'
   filtered product API. These never touch Amazon/Rainforest directly and
   are compatible with the affiliate-model approach (callers get SafeCartKids'
   filtered/affiliate-linked product data, never raw inventory access).

## Checklist

- [x] Repo scaffold — Node.js + Express + PostgreSQL (2026-07-02). Repo was
      completely empty (no commits, no package.json) at session start, so
      this stack was chosen per the task's default-if-uninitialized instruction.
- [x] DB migrations for `accounts`, `api_keys`, `api_key_usage_daily`, applied
      to a live local Postgres instance (2026-07-02). Postgres 16 was
      installed but not running in the container; started via
      `service postgresql start`. Created a dev role/db
      (`safecartkids`/`safecartkids`) — credentials are in `.env` (gitignored)
      and mirrored in `.env.example` with a placeholder-safe example password.
- [x] Key generation + hashing module — `src/utils/apiKey.js` (2026-07-02).
      `sck_live_`/`sck_test_` prefixed tokens (24 random bytes, base64url),
      SHA-256 hashed at rest, non-secret `key_prefix` stored for fast lookup.
- [x] Rate-limit config per tier (free/developer/production) — tier table in
      `src/config/tiers.js`; enforcement via `src/middleware/rateLimit.js`
      in-memory fixed-window limiter, applied to the sample consumer route
      (2026-07-02).
- [x] Endpoints: create / revoke / rotate / list keys — `src/routes/keys.routes.js`
      + `src/controllers/keysController.js` + `src/services/apiKeyService.js`,
      all scoped to the authenticated account (2026-07-02). Manually verified
      end-to-end via curl (register/login/create/list/rotate/revoke).
- [x] Usage tracking middleware — `src/middleware/apiKeyAuth.js` updates
      `last_used_at`/`request_count` and upserts `api_key_usage_daily` on every
      authenticated consumer request, fire-and-forget so it never blocks or
      fails the caller's response (2026-07-02).
- [x] Tests for key lifecycle — `tests/apiKey.util.test.js` (key
      generation/hashing) and `tests/keys.integration.test.js` (23 tests:
      register/login, create/list/revoke/rotate, account scoping, consumer
      auth via issued key, usage tracking, rate limiting). All passing
      against a live `safecartkids_test` Postgres database (2026-07-02).
- [x] Final summary + follow-up items — see bottom of this file (2026-07-02).

## Key decisions / assumptions (do not re-litigate)

- **Stack**: Node.js + Express + PostgreSQL (`pg` driver), migrations via
  `node-pg-migrate` (SQL/JS migration files committed under `migrations/`,
  applied with `npm run migrate:up`).
- **Key format**: `sck_live_<random>` / `sck_test_<random>`, mirroring
  Rainforest/Stripe-style prefixed tokens. Environment recorded in a DB
  column, not just inferred from the prefix.
- **Hashing**: SHA-256 of the full plaintext key (hex digest), not bcrypt.
  API keys are high-entropy random tokens (not low-entropy user passwords),
  so a fast deterministic hash is the correct choice (this is what
  Stripe/GitHub do for API tokens) — it allows O(1) lookup by hash and
  avoids the intentional slowness of bcrypt, which is unnecessary here and
  would add latency to every authenticated request.
- **Lookup**: a non-secret `key_prefix` (prefix + first several random chars)
  is stored in plaintext alongside the hash, both unique-indexed, so incoming
  keys can be found without a full-table hash comparison scan.
- **Account auth**: minimal email/password (bcrypt-hashed) + JWT session,
  since API keys must belong to *some* authenticated account and no existing
  auth system was found in the (empty) repo. This is intentionally minimal —
  not a full user-management system.
- **Rate limiting**: in-memory sliding/fixed-window counters keyed by API key
  id, using per-tier limits from `src/config/tiers.js`. Documented follow-up:
  swap for Redis-backed counters before running multiple app instances.
- **Rotation**: rotating a key revokes the old row (status=revoked) and
  inserts a new row with `rotated_from_id` pointing at the old key, rather
  than mutating the key in place — preserves an audit trail.

## Follow-ups intentionally out of scope

- Billing integration (usage data is tracked, not yet connected to invoicing)
- Admin dashboard / UI for account or key management
- Distributed (Redis-backed) rate limiting for multi-instance deployments
- Email verification / password reset flows for accounts
- Automatic key expiration policies

## Final summary (2026-07-02)

**Endpoints created:**
- `POST /api/auth/register`, `POST /api/auth/login` — SafeCartKids account
  auth (email/password), returns a session JWT.
- `POST /api/keys` — create a key (`name`, `tier`, `environment`), returns the
  plaintext key exactly once.
- `GET /api/keys` — list the caller's account's keys (metadata only, never
  plaintext or hash).
- `POST /api/keys/:id/revoke` — revoke an active key (404 if already
  revoked/not owned).
- `POST /api/keys/:id/rotate` — revoke + reissue in one transaction, new row
  links back via `rotated_from_id` for audit trail.
- `GET /api/v1/products` — sample consumer-facing route gated by an `sck_`
  key, demonstrating the affiliate-model boundary (never proxies to
  Rainforest, never returns raw Amazon data or the Rainforest credential).

**Key format:** `sck_live_<random>` / `sck_test_<random>` (24 random bytes,
base64url-encoded), matching the Rainforest/Stripe-style prefixed-token
convention.

**Hashing:** SHA-256 hex digest of the full plaintext key, stored in
`api_keys.key_hash`; a non-secret `key_prefix` (prefix + 8 chars) is stored
alongside for O(1) candidate lookup before hash comparison. Account
passwords use bcrypt (bcryptjs), which is the correct choice for low-entropy
user-chosen secrets — the opposite tradeoff from API keys.

**Follow-up items intentionally left out of scope:** billing integration,
admin dashboard, Redis-backed distributed rate limiting, account email
verification/password reset, automatic key expiration. See list above.
