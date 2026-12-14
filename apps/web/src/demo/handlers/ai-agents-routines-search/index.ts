/**
 * AI, agents, routines and search: agent sessions (the AI chat) with the ACP
 * wire format, saved agents and runtimes, routines and their runs, the For
 * you feed, connections, full-text search, universal input, AI edits and
 * the smaller cognition endpoints. See `ai/provider.ts` to plug in another
 * answer source (the local WebGPU model).
 */
import { DEMO_TOOLS } from '../../tools';
import { registerExtraModel, unregisterExtraModel } from './agents/models';
import { DASHBOARD_PROVIDER } from './ai/dashboard';
import { registerAiProvider } from './ai/provider';
import { search } from './search/engine';
import './agents/harness';
import './agents/graphql';
import './agents/roster';
import './agents/home-dashboard';
import './agents/screen';
import './search/routes';
import './search/universal-input';
import './routines/routines';
import './routines/suggestions';
import './cognition/connectors';
import './cognition/misc';
import './cognition/ai-edit';

declare global {
  // Lets the optional local-model module plug in without importing this domain.
  var __MACRO_DEMO_AI__:
    | {
        registerAiProvider: typeof registerAiProvider;
        registerExtraModel: typeof registerExtraModel;
        unregisterExtraModel: typeof unregisterExtraModel;
        search: typeof search;
      }
    | undefined;
}

// The dashboard builder is a demo tool: the plain URL answers as main does.
if (DEMO_TOOLS) registerAiProvider(DASHBOARD_PROVIDER);

globalThis.__MACRO_DEMO_AI__ = {
  registerAiProvider,
  registerExtraModel,
  unregisterExtraModel,
  search,
};
