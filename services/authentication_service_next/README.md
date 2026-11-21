# Direct browser authentication (test only)

This parallel binary implements browser login through ZITADEL and emits the
existing Macro HS256 API-token contract. It leaves the original authentication
service in place for rollback. It does not implement the complete legacy
service surface and must not replace all `/auth` traffic.

The gateway strips `/auth`. Routes inside this service are `GET /login/sso`,
`GET /oauth/redirect`, `POST /jwt/refresh`, `GET|POST /logout`, and `GET /health`.
Forward only these selected routes during a test rollout. Legacy user APIs,
internal account/team endpoints, provider grants, webhooks, signup effects,
password/Google/Apple routes, native session-code handoff, and billing remain
outside this binary. `is_mobile=true` is rejected before creating login state.

## Configuration

All values are process environment; never commit secret values or pass them in
command arguments. The public OIDC issuer is pinned to `https://auth.fintaro.ai`.
The test frontend and registered callback/logout URLs must be exactly:

- `AUTH_NEXT_FRONTEND_URL=https://macro-test.servas.ai`
- `AUTH_NEXT_CALLBACK_URL=https://macro-test.servas.ai/auth/oauth/redirect`
- `AUTH_NEXT_POST_LOGOUT_URL=https://macro-test.servas.ai/app/login`

Required provider values are `ZITADEL_CLIENT_ID`, `ZITADEL_PROJECT_ID`, and
`ZITADEL_ORGANIZATION_ID`. Set `ZITADEL_CLIENT_AUTH_METHOD=none` for a registered
public client with no `ZITADEL_CLIENT_SECRET`; set it to `client_secret_basic`
and provide that secret for a registered confidential client. Both modes use
Authorization Code with PKCE S256, nonce, and a one-use server transaction.
An inconsistent mode/secret fails startup.

Configure the application to assert both `urn:zitadel:iam:org:project:roles` and
`urn:zitadel:iam:org:project:<ZITADEL_PROJECT_ID>:roles` in the ID token. Both
must contain `macro-user` for the configured exact organization. A role in any
other project or organization cannot authorize provisioning. Missing claims
fail closed. The integration requests the explicit project audience and role
scopes. ZITADEL also includes the project's registered application client IDs.
Set `ZITADEL_PROJECT_AUDIENCES` to the bounded unique JSON array containing the
project ID and all registered client IDs from the operator's own project
readback. The current client audience remains mandatory; azp must match it whenever
present and is required for multiple audiences. The set is bounded to 2..17
unique entries; unlisted audiences are rejected. Enable ID-token user-info assertion
in the test web client so the requested verified email/profile claims appear. RS256 is the accepted provider signing algorithm.

Provide `DATABASE_URL`, `AUTH_NEXT_MACRO_SIGNING_KEY` (at least 32 bytes, the
existing test Macro signing key), and
`AUTH_NEXT_MACRO_TENANT_ID=11111111-1111-4111-8111-111111111111`.
The minted audience is exactly `22222222-2222-4222-8222-222222222222`, issuer
`macro-test.servas.ai`, and the fields are `tid`, `email`, `fusion_user_id`
(internal UUID), `macro_user_id` (existing profile ID), optional `root_macro_id`,
and optional `macro_organization_id`. The provider ID token never becomes an API
token. The local HS256 token carries a nonempty non-`macro` key identifier;
legacy consumers require it to select their HMAC access-token verifier. Production origins/issuer configuration are deliberately unsupported.

`AUTH_NEXT_BIND` defaults to `127.0.0.1:8080`; a container needs an explicit
`0.0.0.0:8080`. Apply both additive identity/session and identity-epoch migrations using the normal
migration procedure before starting. The main binary does not run migrations.
Start with `cargo +1.94.0 run -p authentication_service_next` or the built binary.
No deployment or secret changes are performed by the source implementation.

## Browser and identity behavior

The default successful destination is `/app`; valid original destinations are
restricted to the exact HTTPS frontend origin, without credentials. The existing
browser client's additional URL encoding is decoded once before validation.
The five-minute transaction uses an independent Secure HttpOnly host-only
`__Host-macro_oidc_txn` cookie; nonce and PKCE verifier stay server-side. State is
consumed even on provider denial, wrong browser, expired transaction, missing
code, or replay. A new browser login replaces its transaction cookie.

The existing test cookies are `local-macro-access-token` and
`local-macro-refresh-token`, Secure HttpOnly host-only with Path=/ and SameSite=Lax.
The readable `login=true` cookie is a UX marker only. Browser refresh retains the
snake_case JSON shape with the short-lived `access_token` and an empty
`refresh_token` string for compatibility. The actual rotating opaque refresh
credential is delivered only in the Secure HttpOnly refresh cookie, never in the
browser JSON body. Internal authentication-service token values remain unchanged
so cookie issuance can use the real new credential.
The session has a fixed 30-day absolute deadline; API tokens last at most 15 minutes.
Cross-origin refresh/logout requests are rejected. No wildcard origins are used.

Existing identities must be bridged through explicit reviewed immutable UUID
mapping. Unknown authorized subjects may create a new internal UUID and profile;
a matching email fails closed without adopting an existing account. No Stripe,
email, or signup side effects run. New profiles receive exactly the existing local
`self_serve` base role and a verified-email row for the OIDC-verified address,
atomically with their account/profile. The standard base role must already exist;
missing role configuration or an email-verification reservation owned by another
account rolls back the entire new account, without adopting or changing that
reservation. No organization
is inferred from email, and no paid/organization/agent role is granted. Profile
billing remains absent. Already mapped accounts keep their existing roles and
verification rows unchanged; this is not a backfill. The store has an explicit optional historical
issuer alias API; startup keeps it disabled until operators verify both domains
are the same provider instance. Provider tokens are not retained.

Logout revokes the local family, clears local cookies, and redirects to the
registered provider end-session endpoint using client ID and the exact registered
post-logout URL. It never places a bearer token or ID token in a URL.

## Validation and remaining rollout gates

Pure tests use a local fake OIDC discovery/JWKS/token provider and test-only RSA
key fixture; no real identities or provider secrets are used. Run:

```sh
cargo +1.94.0 test -p authentication_service_next --lib
AUTH_STORE_TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:55446/identity_store \
AUTH_STORE_SCHEMA_ROOT="$PWD" \
cargo +1.94.0 test -p authentication_service_next --lib \
  store::test::postgres_identity_and_session_contract -- --ignored --nocapture
```

Use only a dedicated disposable database server for the ignored database test;
it creates and drops its own test database and applies the actual baseline
schema plus both additive authentication migrations. The fixture covers bridge conflicts,
concurrent provisioning, refresh reuse, absolute expiry, and atomic callback state.
It also exercises the real HTTP refresh route against PostgreSQL: JSON contains
no opaque refresh credential, both new HttpOnly cookies remain valid, two cookie
rotations preserve the epoch, and replay still commits family revocation.

Before a real rollout, prove the exact configured application/project/org claims,
review the explicit legacy identity bridge, and verify cookies and redirects in
the real browser/gateway. The legacy browser logout calls the JSON logout API and then navigates the
separately configured auth-logout destination. The matching direct-canary
frontend instead serializes logout with refresh and navigates to /auth/logout
without fetching the provider redirect. Verify both paths in a real browser
before cutover.
No authenticated provider/browser E2E is claimed here.
Provider JWKS are cached across OIDC adapter clones. Each code exchange sends the
authorization code only once. Verification uses the existing RS256-only
openidconnect verifier with exact issuer, nonce, audience and authorized-party
checks. An unknown matching signing key refreshes only the pinned discovery JWKS
URL and retries verification once against that same token response. Missing or
empty key IDs and invalid signatures do not trigger this retry.

The cache refreshes on the next exchange after five minutes; no background task
or restart is needed. A process-wide 30-second minimum interval includes failed
attempts and coalesces concurrent refreshes. A rotation inside that interval can
temporarily deny new-key logins; the user must start a new login after the
interval, because consumed authorization codes are never replayed. Every refresh
has a five-second total HTTP timeout, rejects redirects, and accepts at most
256 KiB and 64 supported keys. Replacement is atomic and removes retired keys;
there is no accumulated key-ID cache. ID tokens require a nonempty key ID of at
most 200 bytes and are limited to 16 KiB at the adapter verification boundary.
The existing library discovery and token-response parsing precede those adapter
limits.

Failed refreshes preserve the last good set. Known cached keys remain usable
until the five-minute age bound; expired caches and unknown-key refresh failures
deny login with a temporary JWKS availability error. A successful fetch that
still has no matching key is a distinct rejection, as are signature and claims
failures. No token contents, provider response bodies, or key IDs are logged.
Same-ID key-material changes are learned by the five-minute refresh, not by
retrying bad signatures. The refresh budget is per process, not distributed.
Wiremock tests exercise two independently generated RSA keys, replacement,
concurrent callbacks, periodic refresh, outage recovery, response limits,
one token request per exchange and rejection of invalid claims after rotation.
Real-provider/browser rotation and operational monitoring remain rollout gates.
The matching canary frontend coordinates cookie refresh across tabs with Web
Locks and the shared epoch described below. Browsers lacking that contract
cannot refresh direct sessions. Real concurrent-tab and abort/Set-Cookie
transport probes remain cutover blockers until browser-tested.
An opt-in lifecycle reader can recheck user state, the exact active project/org
`macro-user` grant and exact-owner project status before each local refresh;
configure it as described below.
Backchannel logout and provider-session revocation are not event-consumed. Local revocation does not invalidate an
already issued stateless API token before its 15-minute expiry. These lifecycle
and API-consumer gates, native handoff, remaining legacy APIs, and operational
provider/token revocation must be completed before declaring full migration.

## Deliberate test-core conventions

This unused parallel binary reads only explicit isolated environment values; its
bootstrap has a narrow lint exception instead of hosted Doppler defaults. The
PostgreSQL adapter intentionally uses bound runtime SQL, with the measured query
and lock review in [STORE.md](STORE.md), rather than a production compile-time
SQLx connection/cache. Error chains stay internal and HTTP failures are generic.
Typed root-cause errors, validated credential/identifier wrappers, and propagated
request/queue trace context with a real Tempo check remain productionization work;
this package does not claim complete repository-convention or observability
compliance. Test RSA keys are generated ephemerally in memory, never committed.

The test-only binary is explicitly excluded from the shared Hakari feature
union, using the repository's existing exclusion mechanism. Its isolated OIDC
dependencies must not change production service cache fingerprints or add the
shared native dependency graph to this unused parallel binary. The normal
`cargo x deps` generator still records its workspace source closure.

## Browser refresh coordination contract

Successful callbacks issue a new Secure host-only readable
`__Host-macro_session_epoch` and clear `__Host-macro_session_ending`. Refresh
never changes those markers. Logout and invalid refresh clear credentials and
set the ending marker. These markers carry no credentials and grant no access.
The canary frontend serializes refresh and logout across tabs with Web Locks,
checks the shared epoch before and after refresh, and rejects missing Web Locks
or missing epoch for direct sessions. Deploy the matching backend before the
canary frontend. Real cross-tab browser and transport-abort probes remain required;
already issued access JWTs still live until their expiry.

## Login-start admission (single-replica test deployment)

The browser HTTP adapter admits at most 120 login starts in any sliding 60-second
window and at most 8 concurrent `begin_login` calls per process. Admission occurs
before provider authorization and PostgreSQL transaction creation. A full
sliding window returns HTTP 429 with a whole-second, rounded-up `Retry-After`.
Concurrent-capacity saturation returns HTTP 503 with `Retry-After: 1`; a poisoned
admission state fails closed with HTTP 503 and no rate-reset claim. The admission
clock is read under the same mutex that orders the timestamp FIFO. Pending-future
cancellation releases the concurrency permit, but an already admitted start
still consumes its window entry. Callback, refresh and logout are not throttled.

This is deliberately a global test budget. All gateway users share it. The
adapter never treats `Forwarded`, `X-Forwarded-For` or `X-Real-IP` as trustworthy
client identity and creates no per-header/IP buckets. This does not establish
per-client fairness or a trusted gateway IP protocol. Process restarts reset
this in-memory budget and multiple replicas would each have their own budget.
The fixed timestamp log holds at most 120 entries; denied attempts add none.
Login persistence additionally shares a 1000-row cap across cooperating instances
using the same database. Each admitted store call takes one transaction-scoped
advisory lock, reclaims at most 1000 expired login rows, checks at most 1000 rows
through the expiry index, and inserts only when a slot remains. Cleanup commits
even when capacity is full; valid callback state is never evicted for admission.
A full store returns the same generic HTTP 429 with a rounded-up `Retry-After`
until the earliest retained deadline (at least one second); no transaction cookie
is set. Storage failures return generic HTTP 500. The existing process-owned
minute timer also calls bounded `cleanup_expired(1000)`, including while idle.

The row cap survives process restarts and bounds shared login state under
concurrent writes from this implementation. It is a cooperating-writer guarantee,
not a database constraint: old binaries, direct SQL and other writers can exceed
it. Existing oversized tables are cleaned only in bounded batches, and admission
fails closed while at least 1000 rows remain. The five-second statement timeout
also bounds each advisory-lock wait. The store explicitly uses READ COMMITTED
for a fresh post-lock capacity view. Instances still multiply the in-memory
start rate and concurrency budgets; this is not a distributed production rate
limiter, request fair sharing, or a cap on account/session/refresh-token rows.
The fixed global timestamp bucket holds at most 120 entries and zero IP/header
buckets, so forged headers or new source addresses cannot grow key state.


## Optional provider lifecycle reader

Set `AUTH_NEXT_LIFECYCLE_ENABLED=true` and `AUTH_NEXT_LIFECYCLE_KEY_FILE` to a
mounted dedicated reader key JSON. The reader must have only the test project's
`PROJECT_OWNER_VIEWER` machine membership; never mount an operator key. Required
key fields are `userId`, `keyId`, `key` (RSA PEM), `expirationDate`, `issuer`,
`orgId`, `projectId`, and `role`. Unknown metadata is ignored. Issuer, organization
and project must match the existing exact configuration; `role` must be
`PROJECT_OWNER_VIEWER`. Expired/invalid keys fail startup. The file must be regular,
bounded to 64 KiB and inaccessible to other users outside its owner/group. Runtime
also stops using the key at expiration. Secret content and response details are
never logged. Disabled/absent enablement preserves the existing test behavior and
makes no lifecycle guarantee; a key path while disabled is rejected.

The reader uses RS256 JWT-bearer machine authentication with the canonical issuer
as audience and only `openid urn:zitadel:iam:org:project:id:zitadel:aud`. No provider
access token or raw key is stored in PostgreSQL. API access tokens are cached in
memory for at most 60 seconds, but user/grant/project decisions have no cache. Each check
uses read-only user lookup, exact user/project grant search and exact-owner
project status, an organization header, fixed destinations, TLS verification,
no redirects, 64 KiB response bounds,
3-second request timeouts and an 8-second total bound including token contention.
An exact active user, active `macro-user` grant and active exact-owner project
are required. Explicit inactive/locked/deleted/suspended/initial user,
confirmed gRPC not-found, missing role or inactive grant revokes local families
for only that stored issuer+subject, without excluding the identity mapping.
A later legitimate provider reactivation can therefore log in again with the new
identity epoch, while old families remain invalid. See the identity epoch and
old-writer rollback boundaries in [STORE.md](STORE.md).

Invalid local refresh/reuse is checked first in its own committed transaction;
provider failure cannot suppress replay revocation. No PostgreSQL row lock remains
held during HTTP. Rotation then rechecks local generation, expiry, mapping, identity epoch and
revocation atomically. Provider timeout, 403/429/5xx, malformed or incomplete
response or unknown state produce generic 503 with no Set-Cookie and no refresh
consumption because these failures occur before rotation. Persistence failures
also return generic 503 without Set-Cookie, but a lost COMMIT acknowledgement can
mean rotation already committed: no exactly-once retry guarantee is implied. Only
confirmed rollback/preflight failure guarantees an unconsumed refresh; an unknown
commit outcome requires reauthentication and retrying an old token can trigger
strict replay revocation. Definitive denial produces generic 401 and clears local
cookies only after identity-scoped revocation succeeds. An unavailable
reader never authorizes rotation. This is refresh-time polling, not background
revocation: existing stateless JWTs remain valid through their own expiry and
consumer leeway; API keys, sockets, provider-session logout, operational JWKS rotation verification and
independent organization disablement remain separate gates.

Protocol fields follow the [same-version user and grant definitions](https://github.com/zitadel/zitadel/blob/v4.20.3/proto/zitadel/user.proto)
and [Management API](https://github.com/zitadel/zitadel/blob/v4.20.3/proto/zitadel/management.proto).

### Project lifecycle boundary

The dedicated `PROJECT_OWNER_VIEWER` reader also reads its exact project's
`GET /management/v1/projects/{id}` before authorizing refresh. An inactive project
or a structured not-found response denies refresh and advances the local identity
epoch through the existing lifecycle policy; restoring the project does not
resurrect old refresh families. Unknown states, scope mismatches, authorization
failures, malformed or oversized bodies, and transport failures remain temporary
failures without consuming the token. No project-status cache is used. The
existing eight-second operation bound includes this read; project tokens retain
the existing maximum 60-second cache.

The reader has no organization-read permission: `/management/v1/orgs/me` returns
403 with the deployed read role. Organization deactivation is not covered by
this gate and needs its own minimal read contract before production. Neither
this project check nor local identity revocation immediately invalidates already
issued stateless access JWTs (900 seconds plus verifier tolerance), API keys,
MCP credentials, or open sockets. Connected cross-service traces in Tempo remain
unverified; `lifecycle.project` records no arguments or credentials and uses the
shared `macro_tower_layers::inject_trace_headers` outbound helper. Injection is
a no-op until the runtime has an OpenTelemetry subscriber and propagator; this
change does not add that bootstrap or an exporter. The shared layer crate keeps
its normal workspace-hack default; this isolated test binary opts out of that
feature to retain its independent dependency graph.

## Credential and startup diagnostics boundary

Client secrets, local signing keys, database URLs, lifecycle private keys and the
lifecycle access-token cache use an owned redacting type with explicit exposure
at SDK/crypto/database boundaries and zeroization on drop. The type has no Display
or Serialize implementation. SDK-owned copies and temporary protocol buffers are
not a claim of whole-process memory erasure. No credential wire format changes.

The binary returns rootcause reports containing a typed safe bootstrap phase,
without the underlying adapter error text or source chain. This gives stable
configuration/lifecycle/database/issuer/discovery/listener/server diagnostics
without echoing rejected URLs, key paths, provider responses or credentials.
Detailed runtime port errors, provider-ID types and connected Tempo traces remain
separate production gates; this boundary does not claim to complete them.
