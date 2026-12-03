import type { MacroDemoAgentApi } from '../agent/runtime/agent';
import { publish } from '../graphql/pubsub';
import { resetDemo, restartDemo, switchDemoLocale } from '../lifecycle';
import type { DemoStartFlow } from '../store/meta';
import type { DemoStore } from '../store/store';
import type { DemoLocale, DemoSession } from '../store/types';
import type { MacroDemoWebMcpApi } from '../webmcp';
import { demoActivity, whenDemoIdle } from './activity';
import { clearDemoIssues, DEMO_UNHANDLED, type DemoIssue } from './diagnostics';
import { registeredFilePrefixes } from './files';
import { listDemoRoutes } from './router';
import { emitGateway, type GatewayFrame } from './ws/gateway';

/**
 * Bumped when a member of `window.__MACRO_DEMO__` changes incompatibly. Tests
 * and the smoke check read it; add members freely, never repurpose one.
 */
export const DEMO_API_VERSION = 1;

/**
 * `window.__MACRO_DEMO__`: the demo's test and debugging hooks. The e2e
 * suite and `scripts/smoke.ts` depend on every member; README.md documents
 * them.
 */
export type MacroDemoApi = {
  readonly version: number;
  /** Resolves once the store is loaded and every domain has registered. */
  readonly ready: Promise<void>;
  readonly isReady: boolean;
  readonly store: DemoStore;
  /** The content locale of the loaded world. */
  readonly locale: DemoLocale;
  readonly session: DemoSession | undefined;
  /** What the demo could not answer properly (a live array). */
  readonly unhandled: readonly DemoIssue[];
  /** Forgets the recorded issues, e.g. between routes of a test. */
  clearUnhandled(): void;
  /** Demo requests in flight and answered so far. */
  activity(): { inFlight: number; answered: number };
  /** Resolves true once no demo request was in flight for `quietMs`. */
  idle(quietMs?: number, timeoutMs?: number): Promise<boolean>;
  /** Reseeds every world and reloads signed in as the demo user. */
  reset(locale?: DemoLocale): Promise<void>;
  /** Reloads into a start flow on a clean app. */
  start(flow: DemoStartFlow): Promise<void>;
  /** Reloads into the other locale's world. */
  switchLocale(locale: DemoLocale): Promise<void>;
  /** Sends a connection-gateway frame; returns how many sockets got it. */
  emit(frame: GatewayFrame): number;
  /** Publishes a GraphQL subscription payload: `publish('workFeedUpdates', […])`. */
  publish(field: string, payload: unknown): number;
  /** The registered REST routes. */
  routes(): ReturnType<typeof listDemoRoutes>;
  /** Prefixes served by file sources (`registerFileSource`). */
  fileSources(): string[];
  /** Writes pending store changes now. */
  flush(): Promise<void>;
  /**
   * The live agent, while the demo shell is mounted (`agent/`): runs a
   * chapter, answers a request, reports its state.
   */
  agent?: MacroDemoAgentApi;
  /** The WebMCP tools (`webmcp/`): what is registered, and a way to call one. */
  webmcp?: MacroDemoWebMcpApi;
};

declare global {
  interface Window {
    __MACRO_DEMO__?: MacroDemoApi;
  }
}

export function exposeDemoApi(store: DemoStore): void {
  let isReady = false;
  const ready = (async () => {
    await store.ready;
    isReady = true;
  })();

  const api: MacroDemoApi = {
    version: DEMO_API_VERSION,
    ready,
    get isReady() {
      return isReady;
    },
    store,
    locale: store.locale,
    get session() {
      return isReady ? store.session : undefined;
    },
    unhandled: DEMO_UNHANDLED,
    clearUnhandled: clearDemoIssues,
    activity: demoActivity,
    idle: whenDemoIdle,
    reset: resetDemo,
    start: restartDemo,
    switchLocale: (locale) => switchDemoLocale(locale),
    emit: emitGateway,
    publish: (field, payload) => publish(field, payload),
    routes: listDemoRoutes,
    fileSources: registeredFilePrefixes,
    flush: () => store.flush(),
  };

  Object.defineProperty(window, '__MACRO_DEMO__', {
    configurable: true,
    value: api,
  });
}
