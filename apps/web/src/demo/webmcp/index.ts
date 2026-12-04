/**
 * WebMCP for the demo: while the demo runs, the page offers its workspace to
 * AI agents in the browser as tools (`document.modelContext`): tools that
 * read the store, and one tool per command of the live agent's catalogue.
 * Without the browser API nothing is registered and the same tools run from
 * the demo controls' inspector. See the WebMCP section of ../README.md.
 */
import { createEffect, createRoot, on } from 'solid-js';
import { detach } from '../runtime/timing';
import { demoShows, demoToolOffered } from '../settings/access';
import { demoChoice } from '../settings/state';
import { getDemoStore } from '../store/current';
import { liveAgentBridge } from './agent-bridge';
import { createCommandTools } from './command-tools';
import { confirmInPage } from './confirm';
import { watchDeclarativeForms } from './declarative';
import { setWebMcp } from './instance';
import { findModelContext } from './model-context';
import { type CurrentView, createReadTools } from './read-tools';
import { createWebMcp, type WebMcp } from './runtime';
import { registerWebMcpPanelSection } from './section';
import type { DemoTool, ToolInput, ToolOutcome } from './types';
import { readCurrentView } from './view';

/** `window.__MACRO_DEMO__.webmcp`: what tests read (../README.md). */
export type MacroDemoWebMcpApi = {
  state: () => {
    /** The browser has `document.modelContext`. */
    apiAvailable: boolean;
    registered: string[];
    failed: { name: string; error: string }[];
    tools: Pick<DemoTool, 'name' | 'kind' | 'consequential'>[];
  };
  /** Runs a tool the way the inspector does. */
  call: (name: string, input?: ToolInput) => Promise<ToolOutcome>;
  /** Asks the question a sending tool asks; resolves with the answer. */
  confirm: (action: string, details?: readonly string[]) => Promise<boolean>;
};

function liveAgentState(): CurrentView['liveAgent'] {
  const bridge = liveAgentBridge();
  if (!bridge) return 'unavailable';
  return bridge.busy() ? 'running' : 'available';
}

function buildTools(): DemoTool[] {
  // Hidden by the demo's settings (../settings): the page offers no tools.
  if (!demoShows('demo-webmcp')) return [];
  const bridge = liveAgentBridge();
  const readTools = createReadTools(() => ({
    store: getDemoStore(),
    now: () => new Date(),
    view: () => readCurrentView(liveAgentState()),
  })).filter((tool) => demoToolOffered(tool.name));
  return bridge
    ? [...readTools, ...createCommandTools(bridge, confirmInPage)]
    : readTools;
}

function exposeTestApi(runtime: WebMcp): () => void {
  const demo = window.__MACRO_DEMO__;
  if (!demo) return () => undefined;

  const api: MacroDemoWebMcpApi = {
    state: () => ({
      apiAvailable: runtime.state.apiAvailable,
      registered: [...runtime.state.registered],
      failed: runtime.state.failed.map((entry) => ({ ...entry })),
      tools: runtime.tools().map(({ name, kind, consequential }) => ({
        name,
        kind,
        consequential,
      })),
    }),
    call: (name, input = {}) => runtime.call(name, input, 'inspector'),
    confirm: (action, details = []) =>
      confirmInPage({ action, details }, new AbortController().signal),
  };
  demo.webmcp = api;
  return () => {
    if (demo.webmcp === api) demo.webmcp = undefined;
  };
}

/**
 * Builds the tools, registers them where the browser has WebMCP and keeps
 * them in step with the live agent. Returns the function that unregisters
 * everything.
 */
export function installWebMcp(): () => void {
  const runtime = createWebMcp({ buildTools });
  setWebMcp(runtime);

  const removeSection = registerWebMcpPanelSection();
  const removeTestApi = exposeTestApi(runtime);
  // Form tools only exist where a browser reads the attributes.
  const stopForms = findModelContext() ? watchDeclarativeForms() : undefined;

  // The action tools follow the agent: there with it, gone with it. All
  // tools follow the parts the demo shows.
  const stopFollowing = createRoot((dispose) => {
    createEffect(
      on([liveAgentBridge, demoChoice], () =>
        detach(runtime.refresh(), 'webmcp tools')
      )
    );
    return dispose;
  });

  const uninstall = () => {
    window.removeEventListener('pagehide', onPageHide);
    stopFollowing();
    stopForms?.();
    removeTestApi();
    removeSection();
    runtime.dispose();
    setWebMcp(undefined);
  };
  // A page kept for back/forward stays as it is; a page that goes, cleans up.
  const onPageHide = (event: PageTransitionEvent) => {
    if (!event.persisted) uninstall();
  };
  window.addEventListener('pagehide', onPageHide);

  return uninstall;
}
