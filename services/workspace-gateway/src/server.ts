/**
 * Bun entry: config, store, adapters, then the HTTP server. An external
 * system with a base URL gets its HTTP adapter; without one its routes
 * answer 503.
 */
import { Telemetry } from '@macro-inc/observability';
import { createServerTracingProvider } from '@macro-inc/observability/server';
import { createApp } from './app';
import { loadConfig } from './config';
import { SqlitePersonDirectory } from './identity/directory';
import { HttpMacroClient } from './macro/client';
import { HttpBrain, NotConnectedBrain } from './ports/brain';
import { HttpPaperclip, NotConnectedPaperclip } from './ports/paperclip';
import { HttpSandbox, NotConnectedSandbox } from './ports/sandbox';
import { HttpSyncLogin, NotConnectedSyncLogin } from './ports/synclogin';
import { openDatabase } from './store/database';
import { JsonStore } from './store/json-store';

const config = loadConfig(process.env);
const tracesUrl = config.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT;
await Telemetry.init({
  serviceName: 'workspace-gateway',
  environment: config.OTEL_DEPLOYMENT_ENVIRONMENT,
  tracesUrl,
  enabled: async () => tracesUrl !== undefined,
  tracingProvider: (resource, getUserId, sampling) =>
    createServerTracingProvider({ tracesUrl }, resource, getUserId, sampling),
});

const db = openDatabase(config.DATABASE_PATH);

const app = createApp({
  macro: new HttpMacroClient(config.MACRO_API_URL),
  directory: new SqlitePersonDirectory(db),
  store: new JsonStore(db),
  brain: config.BRAIN_API_URL
    ? new HttpBrain(config.BRAIN_API_URL, config.BRAIN_API_TOKEN)
    : new NotConnectedBrain(),
  synclogin: config.SYNCLOGIN_API_URL
    ? new HttpSyncLogin(config.SYNCLOGIN_API_URL, config.SYNCLOGIN_API_TOKEN)
    : new NotConnectedSyncLogin(),
  paperclip: config.PAPERCLIP_API_URL
    ? new HttpPaperclip(config.PAPERCLIP_API_URL, config.PAPERCLIP_API_TOKEN)
    : new NotConnectedPaperclip(),
  sandbox: config.SANDBOX_API_URL
    ? new HttpSandbox(config.SANDBOX_API_URL, config.SANDBOX_API_TOKEN)
    : new NotConnectedSandbox(),
  now: () => new Date(),
  localTools: config.ENVIRONMENT === 'local',
});

const server = Bun.serve({ port: config.PORT, fetch: app.fetch });

console.log(`Workspace gateway listening on http://localhost:${server.port}`);

async function shutdown() {
  await server.stop();
  db.close();
  await Telemetry.shutdown();
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
