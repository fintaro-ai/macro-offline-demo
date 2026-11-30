# App domain migration

The production app origin is `https://workspace.fintaro.ai`. Service transport
addresses and registered OAuth identities are separate configuration values.
Changing the app origin does not change the token issuer or callback identity.

## Where URLs come from

| Runtime | App links | Service and identity URLs |
| --- | --- | --- |
| Rust | `AppServiceUrl`: environment default, overridden by `OVERRIDE_APP_SERVICE_URL` | Matching typed URL in `macro_service_urls`, overridden by its `OVERRIDE_*` process variable |
| Infrastructure | `APP_SERVICE_URL` in `infra/packages/shared/src/service_urls.ts` | Separate service and public OAuth tables in the same file |
| Web | `getWebOrigin()`: browser origin; native builds use `VITE_APP_ORIGIN` or the environment default | `SERVER_HOSTS`; MCP setup follows the app origin at `/mcp`; local proxy builds retain their proxy endpoint |
| SDK | `WEB_APP_URLS`, or the client's configured web URL | `HOSTS` or the client's configured service hosts |
| Shared editor | Host app supplies `getWebOrigin()` at editor initialization; otherwise browser origin or `DEFAULT_APP_ORIGIN` for transforms without a page | No service transport configuration |
| AI editing Worker | `CANVAS_RENDER_URL` in each Wrangler environment | Worker-specific service bindings and vars |

Before this change, the production app defaults above pointed at the upstream
app. Neither historical self-host hostname was a default in these tables. A
self-host hostname therefore comes from a process override, build configuration,
the served browser origin, or external gateway configuration. The repository
does not prove which value a running deployment uses; inspect deployment
configuration separately without copying secrets into reports.

Share, invitation, booking, calendar and call generation use `AppServiceUrl`,
`getWebOrigin()`, or the SDK web URL. Editor mention and snapshot exports use
`appOrigin()`. Public notification links default to the production app origin with the
`/notification` prefix. Set `OVERRIDE_NOTIFICATION_PUBLIC_URL` for a separate
public notification endpoint. Internal notification traffic uses
`NotificationServiceUrl`. Upstream API defaults remain available for
development and service transport.

## Compatibility

The explicit historical-origin lists in `macro_cors`, the web/shared-editor
helpers, and native app-link registration accept published links. Recognition
keeps exact HTTPS origins for the migration aliases; lookalike hosts,
credentials, HTTP and unlisted ports are rejected by the new link tests.
Configure exact browser return origins through `FRONTEND_ORIGINS`; keep both
historical origins in that deployment list.

`MCP_EXTRA_ALLOWED_HOSTS` is a JSON array of exact public authorities. The
harness loads it once, passes it to rmcp and the stricter authority guard, and
uses it to build resource aliases. Discovery reports the requested configured
resource with the canonical path. `authorization_servers`, issuer, callback,
registration and token endpoints remain on `McpPublicUrl`. Alias-enabled token
requests must name a configured resource; an omitted resource remains valid.
Existing metadata and token-binding tests cover the stable broker identity.

## Operator checklist outside this repository

Do not deploy as part of the code change. Before a separate rollout:

- [ ] Set `OVERRIDE_APP_SERVICE_URL` and external `APP_BASE_URL` to the new app
  origin. Remove stale overrides that would take precedence over code defaults.
- [ ] Build native apps with `VITE_APP_ORIGIN` matching the new web origin;
  retain the historical desktop/iOS origins, scheme and app-link association
  files. OS universal links require the matching association files on each host.
- [ ] Keep new and historical exact origins in `FRONTEND_ORIGINS` and any
  `ALLOWED_ORIGINS` override; an override replaces the built-in CORS list.
- [ ] Set the authentication service's `APP_RETURN_SCHEMES` to `["macro"]`
  for desktop and iOS sign-in.
- [ ] Add the new host to gateway/Caddy routes, TLS, CORS and ingress. Preserve
  old routes and the public `/notification` route. Route `/mcp` and the OAuth
  well-known metadata paths to the same broker. Preserve the original Host/authority consistently.
- [ ] Add new and historical public MCP authorities to
  `MCP_EXTRA_ALLOWED_HOSTS`. Preserve `OVERRIDE_MCP_PUBLIC_URL` and the other
  registered public identity overrides.
- [ ] Retain registered ZITADEL redirect URIs and add app return
  destinations where required. Keep the Google OAuth callback on its existing
  identity host.
- [ ] Review `MCP_ALLOWED_REDIRECT_HOSTS` for existing OAuth clients. These are
  client callback hosts, not the server's own resource aliases.
- [ ] Verify existing agent registrations and refresh tokens against the old
  endpoints, then discovery, sign-in, sharing and calls from the new app origin.

See the [configuration rule](../../.agents/rules/config-and-service-urls.md)
before changing any copy of a URL table.
