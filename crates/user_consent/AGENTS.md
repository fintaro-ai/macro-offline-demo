# user_consent

## What it is

Usage analytics consent and workspace terms acceptance share the append-only
`user_consent_event` store. The authentication service serves `/user/consent`
for analytics and `/user/terms` for the workspace terms. This crate also
derives the pseudonymous analytics id and checks objections on server events.

## Start here

- `src/domain/service.rs`: `UserConsentServiceImpl` — record, read, objection
  check, retention sweep.
- `src/domain/analytics_id.rs`: `AnalyticsIdKey::analytics_id`, HMAC-SHA256 of
  the user id with `ANALYTICS_ID_SECRET`, cut to 32 hex characters. The one
  function for the browser's id and for server events.
- `src/domain/terms.rs`: current workspace terms version, acceptance, and
  internal evidence lookup by user and version.
- `src/inbound/axum_router.rs`: the consent and terms routes under `/user`.
- `apps/web/src/features/analytics-consent/`: the bottom bar (one answer
  covers `statistik` and `heatmaps`), the two consent switches and the
  objection switch in Settings; `apps/web/src/lib/analytics/consent/` holds
  the pure policy (re-ask after 6 months of a refusal, confirm after 13
  months of a yes, new text version asks again).

## Scope

- Owns: `user_consent_event`. Purposes are `statistik`, `heatmaps` and
  `widerspruch` (`granted = true` means the person objects to the id on server
  counts); sources `leiste`, `einstellungen`, `email` (an objection received by
  email, entered by an operator as a `widerspruch` row). Rows are never updated
  (a trigger refuses it); each grant, refusal and revocation is a new row.
- Rules enforced here: `heatmaps` can be granted only while `statistik` is
  granted; refusing or revoking `statistik` also ends `heatmaps`.
- The analytics id is returned only while `statistik` is granted.
- Not here: the text shown to people (web `analytics-consent` locale), the
  final wording (privacy task), the server events themselves.

## Workspace terms

- `nutzungsbedingungen` events record explicit acceptance through `dialog`
  or `registrierung`. The partial unique index keeps the first acceptance
  per user and version, including its timestamp and client.
- The authentication service supplies `WORKSPACE_TERMS_VERSION`. Set the
  published date in `YYYY-MM-DD` to require acceptance. When unset, the HTTP
  status has an empty `textVersion` and `accepted: true` so clients open the
  workspace. The service refuses acceptance writes in that mode and keeps
  historical evidence queryable.
- The app sends the version it offered. The service rejects stale submissions.
- Use `WorkspaceTermsService::terms_acceptance` for internal evidence. The
  HTTP route requires a personal session and exposes its current status.

## Server events (other services)

Call `UserConsentService::has_objected(user_id)`: `true` only when the
objection switch in Settings is on or an objection by email was entered.
Declining or revoking `statistik`/`heatmaps` (the bar, the consent switches)
is not an objection. Never decided is `false`. Send `analytics_id(user_id)`
instead of the user id; it is the same value the browser uses.

Services with Umami use `objection_lookup::pg_objection_lookup` (feature
`analytics`, with `postgres`): it reads only the `widerspruch` purpose, caches
each answer for 2 minutes (an objection acts within that time) and fails closed
when the store cannot be read.

## Retention

Rows older than 3 years that a newer row of the same user and purpose supersedes
are deleted; the latest row of each purpose stays until the account is deleted,
also a refusal or revocation. Deleting the profile
(`macro_db_client::user::delete_user`) removes all of the user's rows in the same
transaction; the table has no foreign key. Terms acceptances (`nutzungsbedingungen`) are never superseded: each text version is
its own proof. The delete runs in
`UserConsentService::purge_ended`. No scheduler calls it yet: run it from a
scheduled job, or once a month by hand with the SQL in `purge_ended` in
`src/outbound/pg_user_consent_repo.rs`. It deletes in one statement (about 0.8 s for
1M rows); set a `statement_timeout` when scheduling it, and batch it before the
table passes about 10M rows. A purged person reads as never decided and is asked again.

## Checks

- `cargo test -p user_consent --all-features` (`SQLX_OFFLINE` unset; requires
  local MacroDB with migrations applied).
