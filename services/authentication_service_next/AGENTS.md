# authentication_service_next

## Scope

Test-only parallel browser authentication through direct ZITADEL OIDC. The
existing authentication service remains the rollback binary. This service is not
a complete replacement for legacy account, internal, grant, billing, or user APIs.

## Start here

- `README.md`: exact registered URLs, configuration, coverage, and rollout gates.
- `src/secret.rs`: explicit credential exposure; redacted Debug, no Display/Serialize, owned buffers zeroized on drop.
- `src/bootstrap.rs`: safe typed startup phases; no raw adapter errors in process stderr.
- `src/service.rs`: authentication use cases and Macro token policy behind ports.
- `src/lifecycle.rs`: optional dedicated-viewer user/grant/project reads before refresh; fail temporary errors without consuming tokens.
- `src/oidc.rs`: standard OIDC verification and exact project/org role validation.
- `src/http.rs`: browser routes/cookies; never log query strings or credentials.
- `src/store.rs`: PostgreSQL identity bridge, one-use transactions, refresh families.

## Gotchas

- Keep login-start admission global and bounded; forwarded IP headers are not client identity.
- Keep the shared 1000-row login bound atomic under its advisory lock; retain bounded TTL cleanup on capacity denial.
- The process-local rate budget is not per-user fairness or a distributed production limiter; only cooperating writers share the database row cap.
- Keep test-only origin restrictions and the Macro JWT consumer contract explicit.
- Link subjects only by issuer plus immutable subject and reviewed internal UUID;
  email is profile data, never permission to adopt an account.
- Provision the local verified-email row and existing self_serve role atomically for new profiles only; never infer organization membership from email or backfill mapped accounts during login.
- Consume callback state before every denial/error path. Refresh reuse revokes the
  family in a committed transaction; never roll back that revocation on rejection.
- Compare family and identity session epochs at every session lookup/mint path; identity revocation/exclusion updates only its identity row. Keep the insert trigger as a fail-closed guard for old writers.
- Require active exact-owner project state as well as user and grant state before refresh; ambiguous reads remain temporary failures, not identity revocation.
- End refresh inspection transactions before provider I/O; final rotation rechecks local state and temporary errors issue no cookies.
- Never place ID tokens, provider refresh tokens, or bearer handoff codes in URLs.
- Keep the browser JSON `refresh_token` field empty; the opaque refresh credential belongs only in its HttpOnly cookie.
- Keep local tokens in Secure host-only HttpOnly cookies. The readable login marker
  is only a UX hint and must never authorize a request.

## Checks

- `cargo +1.94.0 test -p authentication_service_next --lib` (no database required).
- The ignored PostgreSQL contract test and required environment are in `README.md`.
- Format only this service; do not build the full workspace for this binary.
