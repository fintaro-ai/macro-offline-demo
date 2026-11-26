# user_consent

## What it is

Consent to usage analytics. Keeps the append-only proof of each decision
(`user_consent_event`), serves `GET`/`POST /user/consent` from
`services/authentication_service`, derives the pseudonymous analytics id, and
answers whether a person objected to their user id on server events.

## Start here

- `src/domain/service.rs`: `UserConsentServiceImpl` — record, read, objection
  check, retention sweep.
- `src/domain/analytics_id.rs`: `AnalyticsIdKey::analytics_id`, HMAC-SHA256 of
  the user id with `ANALYTICS_ID_SECRET`, cut to 32 hex characters. The one
  function for the browser's id and for server events.
- `src/inbound/axum_router.rs`: the two routes, mounted under `/user`.
- `apps/web/src/features/analytics-consent/`: the bottom bar (one answer
  covers `statistik` and `heatmaps`), the two consent switches and the
  objection switch in Settings; `apps/web/src/lib/analytics/consent/` holds
  the pure policy (re-ask after 6 months of a refusal, confirm after 13
  months of a yes, new text version asks again).

## Scope

- Owns: `user_consent_event`. Purposes are `statistik`, `heatmaps` and
  `widerspruch` (`granted = true` means the person objects to the id on server
  counts); sources `leiste`, `einstellungen`, `email` (an objection received by
  email, entered by an operator as a `widerspruch` row). Older rows may carry
  `registrierung` or `dialog`. Rows are never updated
  (a trigger refuses it); each grant, refusal and revocation is a new row.
- Rules enforced here: `heatmaps` can be granted only while `statistik` is
  granted; refusing or revoking `statistik` also ends `heatmaps`.
- The analytics id is returned only while `statistik` is granted.
- Not here: the text shown to people (web `analytics-consent` locale), the
  final wording (privacy task), the server events themselves.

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

History is kept while consent stands and for 3 years after it ended (latest
decision is a refusal or revocation), then deleted per user and purpose by
`UserConsentService::purge_ended`. No scheduler calls it yet: run it from a
scheduled job, or once a month by hand with the SQL in `purge_ended` in
`src/outbound/pg_user_consent_repo.rs`. It deletes in one statement (about 0.8 s for
1M rows); set a `statement_timeout` when scheduling it, and batch it before the
table passes about 10M rows. A purged person reads as never decided and is asked again.

## Checks

- `cargo test -p user_consent --all-features` (`SQLX_OFFLINE` unset; requires
  local MacroDB with migrations applied).
