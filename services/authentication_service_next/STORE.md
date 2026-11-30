# Persistent identity and session state

Apply the additive `20261119090003_direct_oidc_identity_sessions.sql` and `20261121141206_auth_identity_session_epoch.sql` migrations before enabling this version. It creates four authentication tables and their indexes; it does not alter existing account/profile schema or import accounts automatically. New-table foreign keys briefly lock `macro_user` and `User`; the migration has a five-second lock timeout.

Construct `PgStore` with its pool or connection URL, then call `with_trusted_issuer` with the exact deployment issuer. Identity imports and verified callbacks reject any other issuer. The optional `with_validated_issuer_alias(true)` maps exactly `https://auth.servas.ai` to `https://auth.fintaro.ai`; enable it only after independently proving those names represent the same instance. No other URL spelling is normalized.

`PreparedIdentity` contains issuer, opaque subject, internal account UUID, profile ID and mapping version. It rejects unknown JSON fields, including accidentally supplied token credentials. `import_prepared_report(mapping, true)` executes the same checks in a transaction and rolls it back; its serializable report contains only that mapping, the outcome and dry-run flag. Apply with `false`. Repeating the same mapping/version is unchanged. Missing profiles, changed links/versions, and a second subject claiming the same issuer/profile are excluded rather than linked. Distinct explicitly mapped profiles may share their existing root account UUID. Exporting source-provider links and operating the import CLI are separate migration work.

The callback must verify the provider signature, issuer, audience, nonce, email verification and required project role before `resolve_identity`. A verified callback atomically records `verified_at` and activates the mapping; a prepared row alone cannot create a session. Existing mappings resolve by their explicit UUID/profile pair, so an email claim change cannot adopt or rename another profile. New subjects create a fresh internal UUID and `macro|email` profile in one transaction; any existing-email/profile collision records an excluded mapping and creates no account. The self-hosted local billing convention uses a unique inert `local-stripe-customer-<UUID>` marker only in required legacy `macro_user.stripe_customer_id`; `User.stripeCustomerId` stays NULL. The store makes no Stripe, welcome-message or signup calls.

Refresh and browser/state tokens are supplied only as lowercase SHA-256 hashes. Token generation/hashing belongs to the authentication service and uses standard cryptographic crates and OS randomness. Every refresh family has a fixed absolute deadline. Rotation locks the family and increments its generation atomically; every old hash remains until that deadline. Two tabs refreshing the same token yield one successful rotation followed by family revocation. A replay revocation commits before returning failure, including invalidation of the successful tab's next token. `lookup_session` checks the current generation, canonical issuer, active identity and exact account/profile mapping. `revoke_session`, `revoke_all_sessions` and `exclude_identity` provide explicit revocation operations.

OIDC state is deleted atomically on every callback attempt, including expiry, wrong/missing browser binding and denial. Only hashed state/browser binding is persisted. Nonce and PKCE verifier are ephemeral server-side protocol state with a maximum fifteen-minute logical TTL. `put_transaction` takes a dedicated two-integer advisory lock, reclaims at most 1000 expired login rows, and inserts only below the shared 1000-row cap. READ COMMITTED is explicit so waiting writers count committed predecessors. The bounded capacity query stops through the existing expiry index after 1000 rows; its count never scans an unbounded table. Cleanup uses an indexed `ANY(ARRAY(... LIMIT ...))` delete to retain bounded work under generic plans. Capacity denial commits cleanup before returning a typed error, while other failures roll back; valid login state is never evicted. The guarantee covers cooperating writers across instances and process restarts; preexisting oversized tables are recovered in batches, and old binaries or direct SQL can bypass it. The HTTP adapter maps capacity to generic 429/Retry-After and storage failure to generic 500, without setting a browser transaction cookie. The main binary already calls `cleanup_expired(1000)` every minute to remove abandoned state and expired families while idle; cleanup bounds expired hash deletion itself before deleting empty expired families. Provider access/refresh tokens and ID tokens are never stored here. The current logout flow uses the registered client ID and post-logout redirect, without an ID-token hint.

`inspect_refresh` validates the current token without rotating, commits family
revocation for any known invalid/reused token, and closes its transaction before
provider I/O. `rotate_session` then repeats its local validation after the external
check. `revoke_identity_sessions` increments the exact trusted issuer+subject session epoch
through its primary key, leaving the mapping active so reactivation can authenticate
again. All session entry points check the epoch as described below. The optional read-only
provider adapter is described in README.md. Provider lifecycle event polling is separate work. `exclude_identity` allows a trusted consumer to revoke mappings and families, but no automatic deactivation feed is implied. Existing access JWTs retain their signed expiry unless their consumers also check session state; session revocation alone does not erase already issued JWTs.

## Identity session epochs

Apply `20261121141206_auth_identity_session_epoch.sql` before this version. The
migration adds constant-zero `session_epoch` and `identity_epoch` columns without
rewriting existing rows. Existing families match until an identity is revoked.
An identity-scoped revoke increments one identity row, independent of its family
count; import exclusion and explicit exclusion use the same fence. Historic
families are not eagerly updated. Lookup, preflight and rotation require exact
epoch equality; inspection can lazily mark an individual stale family revoked.
New authorized logins copy the current epoch, without reviving old families.
Session lookup fences the issuer/subject primary-key read before account/profile
filters, so stale statistics cannot turn it into a scan of every root profile.
The browser coordination epoch is a separate, non-authorizing cookie.

Creation holds a shared identity-row lock while copying its epoch. Rotation and
preflight lock their family, then the identity. Identity revocation/exclusion
never locks all families, so those operations do not invert that lock order.
The refresh-hash insert trigger independently checks the exact identity/profile
and epoch under a shared identity lock, including writes from older binaries.
A stale pre-epoch writer fails the insert before token minting. After a fence,
that older binary cannot create a replacement session with its omitted/default
zero epoch; use an epoch-aware version for the direct-auth rollback path. The
separate legacy authentication rollback does not consume these session tables.
Retire pre-epoch import tools before this migration or any mixed-binary rollback.
Their old identity-then-family exclusion path can deadlock with the insert trigger;
the epoch-aware import path no longer takes family locks. This is a possible
transaction abort, not a successful stale-token mint.
An old `lookup_session` implementation alone does not check epochs: tools or
future callers must also upgrade before treating its result as authorization.

`revoke_all_sessions(user_id)` still updates account families and has no fixed
fanout cap; it is not the active provider-reader path. Do not present this change
as a bounded implementation of that separate account operation. Five-second
statement timeouts bound waits, not arbitrary contention latency. Lost COMMIT
acknowledgements remain ambiguous; generic503 does not prove rollback. Existing
stateless API JWTs keep their signed expiry and consumer leeway.

Run the ignored PostgreSQL contract test against the dedicated disposable PostgreSQL container on loopback port 55446:

```bash
AUTH_STORE_TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:55446/identity_store \
AUTH_STORE_SCHEMA_ROOT=/absolute/path/to/macro \
cargo +1.94.0 test -p authentication_service_next \
  store::test::postgres_identity_and_session_contract -- --ignored --nocapture
```

The test creates its own UUID-named database, applies the repository's baseline and both additive authentication migrations, and drops that database. It covers explicit imports/dry-run/idempotence, root/profile separation, issuer and verification rejection, concurrent provisioning, account collision exclusion, strict concurrent refresh/replay revocation, absolute expiry, single/all-account revocation and one-use browser-bound login state, concurrent admission from independent pools, TTL slot reclamation, and bounded cleanup on legacy overflow denial. No hosted database is used. Runtime SQLx queries are intentional for this isolated service and require no production compile-time database or generated SQLx cache.

Historical pre-epoch database review evidence: all 31 distinct store SQL statements were measured with `EXPLAIN (ANALYZE, BUFFERS)` on disposable PostgreSQL 14.22, using `random_page_cost=1.1`, `work_mem=16MB`, `jit=off`. The seed contained 100,000 accounts/profiles/identities, 300,000 families, 900,000 refresh hashes and 100,000 login transactions. Both custom and forced generic plans used narrowing indexes and showed no sequential scans. A 500-row cleanup batch took at most 30.1 ms on the initial run. Additional skew added 10,000 families to one account and 10,000 generations to one expired family; stale-stat generic, refreshed custom and refreshed generic runs also showed no sequential scans. Identity/account revocation touched 10,003 matching families and took at most 396 ms; cleanup still deleted at most 500 hashes and took at most 11.9 ms in those runs. Transaction statement timeouts are five seconds. These are synthetic local measurements, not hosted latency guarantees. Migration inspection observed `ShareRowExclusiveLock` on the existing `User` and `macro_user` tables during new-table foreign-key creation; that initial four-table migration performed no old-row scans, rewrites or changes to the existing account/profile schema.

Fresh login-bound query evidence: PostgreSQL 18.6, exact container digest
`sha256:5bf4a23aa13fb560903fba932676773ba4ba2729c162e587b09bf539a2e3df56`,
100,000 synthetic login rows, `random_page_cost=1.1`, `work_mem=16MB`,
`jit=off`. Both forced custom and generic plans used the expiry index for
bounded selection and the primary-key index for deletion, with no sequential
scans. Cleanup selected/deleted at most 1000 rows (16.7 ms maximum); capacity
read at most 1000 rows via an index-only scan (1.93 ms maximum). Advisory-lock
and single-row insert plans were also measured under the five-second statement
timeout. These synthetic measurements do not establish hosted latency or
distributed request-rate protection.


Historical pre-epoch optional-lifecycle query review: the exact test PostgreSQL 18.6 image above
was seeded with 100,000 accounts/profiles/identities, 400,000 families and 900,000
refresh hashes. One issuer+subject owned 100,003 families. All five statement
shapes used by preflight and exact identity revocation were measured twice with
forced custom and generic plans, both with stale statistics after growth
(310,000 estimated versus 400,000 actual families) and after ANALYZE. All 40 plans
used narrowing indexes with no sequential scan or statement timeout. Maximum
identity revocation was 4,184.248 ms for exactly 100,003 matching families, under
the existing five-second statement timeout. This measures PostgreSQL 18.6 on the
dedicated local test container, not the older 14.22 environment described above
or a hosted service latency guarantee. That former family-update implementation had no fixed row cap:
its work scales with that identity's family count. Larger sets or contention can
hit the timeout, returning unavailable without minting a new token; it does not
establish arbitrary production-scale revocation capacity.

## Epoch query review on the current test engine

The final query set was measured on the exact PostgreSQL18.6 container digest
above:100,000 accounts,100,000 initial profiles/identities,400,000 families and
1.2million refresh hashes, including100,003 families on one identity. All eight
changed runtime SQLstrings, the trigger key lookup and both refresh INSERTs were
measured with forced custom/generic plans, with stale and refreshed statistics.
Sixty unchanged plans plus six final lookup plans cover the current eleven
shapes. No sequential scan was observed. The exact identity-epoch update touched
one row (maximum1.240ms); actual insert-trigger time was at most5.486ms. These are
synthetic local measurements, not hosted latency or contention guarantees.

An additional20,000 profiles on one root exposed the former lookup's stale
user-index scan:20,000 discarded rows and510 buffer hits, up to10.017ms. The final
LATERAL issuer/subject fence instead used the existing identity primary key in
all six follow-up plans, including the late profile under stale statistics:
one index input row,zero discarded rows,four identity-buffer hits,maximum0.352ms.
Other identity reads can choose existing profile indexes; no arbitrary
multi-issuer/profile-skew guarantee is inferred from their original seed.

Applying the additive epoch migration to100,000 identities and300,000 families
left all three authentication relation filenodes and heap sizes unchanged. The
observed locks were AccessExclusive on identities/families andShareRowExclusive
on refresh hashes. Lock acquisition uses the five-second lock timeout; acquired
locks remain until commit. Constant
defaults add no table rewrite; lock acquisition can still fail and must be retried
under the normal migration procedure after blockers are resolved. All865 SQLx
versions in this frozen source, including the new epoch migration, applied
successfully on an independent empty PostgreSQL18.6 database. Historical source
migrations were not edited. This is not a live namespace or production migration.
