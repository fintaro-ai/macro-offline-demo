/**
 * The gateway's HTTP app: `/health`, then every `/workspace` route behind
 * the session check. Routes are grouped by the system they need (spec
 * "Ownership proposal"): group A in `routes/core.ts`, `dashboard.ts`,
 * `work.ts`, `it.ts`; groups B–E in `routes/connected.ts`. Group F
 * (demo-only: personas, switch, demo fill/reset) is deliberately absent.
 */
import { Telemetry } from '@macro-inc/observability';
import { type Context, Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HttpError } from './errors';
import { type Caller, resolveCaller } from './identity/caller';
import type { PersonDirectory } from './identity/directory';
import type { MacroPort } from './macro/client';
import type { BrainPort } from './ports/brain';
import type { PaperclipPort } from './ports/paperclip';
import type { SandboxPort } from './ports/sandbox';
import type { SyncLoginPort } from './ports/synclogin';
import { registerConnectedRoutes } from './routes/connected';
import { registerCoreRoutes } from './routes/core';
import { registerDashboardRoutes } from './routes/dashboard';
import { registerItRoutes } from './routes/it';
import { registerWorkRoutes } from './routes/work';
import type { JsonStore } from './store/json-store';

export interface Deps {
  macro: MacroPort;
  directory: PersonDirectory;
  store: JsonStore;
  brain: BrainPort;
  synclogin: SyncLoginPort;
  paperclip: PaperclipPort;
  sandbox: SandboxPort;
  now: () => Date;
  /** `ENVIRONMENT=local`: tools for local runs, such as advancing an order. */
  localTools: boolean;
}

const SMALL_BODY = 256 * 1024;
const PHOTO_BODY = 4 * 1024 * 1024;

const tooLarge = (c: Context) => c.json({ error: 'Anfrage zu groß' }, 413);

export type GatewayEnv = { Variables: { caller: Caller } };
export type GatewayApp = Hono<GatewayEnv>;

export function createApp(deps: Deps): GatewayApp {
  const app: GatewayApp = new Hono<GatewayEnv>();

  app.get('/health', (c) => c.json({ ok: true }));

  // One span per request, joined to the browser's trace (`traceparent`).
  // Its fields hold ids only: the opaque person id, never the Macro user id.
  app.use('/workspace/*', async (c, next) => {
    const traceparent = c.req.header('traceparent');
    const run = () =>
      Telemetry.span(
        'workspace.request',
        { attributes: { 'http.request.method': c.req.method } },
        async (span) => {
          await next();
          // After `next`, the route path is the matched handler's.
          span.setAttr('http.route', c.req.routePath);
          span.setAttr('http.response.status_code', c.res.status);
          if (c.res.status >= 500) {
            span.error(new Error(`HTTP ${c.res.status}`));
          }
          const caller = c.get('caller');
          if (caller) {
            span.setAttr('workspace.tenant', caller.tenant);
            span.setAttr('workspace.person_id', caller.persona.id);
          }
        }
      );
    if (traceparent) {
      await Telemetry.remoteContext(traceparent).run(run);
      return;
    }
    await run();
  });

  // Bodies are small JSON; only delivery-note photos need more.
  const smallBody = bodyLimit({ maxSize: SMALL_BODY, onError: tooLarge });
  const photoBody = bodyLimit({ maxSize: PHOTO_BODY, onError: tooLarge });
  app.use('/workspace/*', (c, next) =>
    c.req.path === '/workspace/lieferscheine'
      ? photoBody(c, next)
      : smallBody(c, next)
  );

  // Every route resolves the person from the Macro session first.
  app.use('/workspace/*', async (c, next) => {
    const result = await resolveCaller(deps, {
      cookie: c.req.header('cookie'),
      authorization: c.req.header('authorization'),
    });
    if (result.kind === 'signed-out') {
      return c.json({ error: 'Nicht angemeldet' }, 401);
    }
    if (result.kind === 'no-profile') {
      return c.json({ error: 'Kein Arbeitsplatz-Profil' }, 403);
    }
    c.set('caller', result.caller);
    await next();
  });

  registerCoreRoutes(app, deps);
  registerDashboardRoutes(app, deps);
  registerWorkRoutes(app, deps);
  registerItRoutes(app, deps);
  registerConnectedRoutes(app, deps);

  app.notFound((c) => c.json({ error: 'Nicht gefunden' }, 404));
  app.onError((error, c) => {
    if (error instanceof HttpError) return c.json(error.body, error.status);
    Telemetry.error(error);
    return c.json({ error: 'Interner Fehler' }, 500);
  });

  return app;
}
