/**
 * The optional local AI (WebGPU): registers the local model as an AI
 * provider of the AI domain, adds its section to the demo controls, lists it in the model catalog while it is
 * ready, and starts WebGPU detection (which loads the model again when the
 * visitor had turned it on). Everything else lives in `src/demo/ai/`; the
 * model files are served from the visitor's folder by `ai/local/folder.ts`.
 */

import { localAiText } from '../../ai/local/messages';
import { answerLocally, LOCAL_AI_PROVIDER } from '../../ai/local/provider';
import {
  initLocalAi,
  localAiEngine,
  localAiState,
  subscribeLocalAi,
} from '../../ai/local-model';
import { registerLocalAiPanelSection } from '../../ai/ui/panel';
import { detach } from '../../runtime/timing';
import { getDemoStore } from '../../store/current';
import {
  registerExtraModel,
  unregisterExtraModel,
} from '../ai-agents-routines-search/agents/models';
import { readPrompt } from '../ai-agents-routines-search/ai/mentions';
import {
  type AiTurn,
  registerAiProvider,
} from '../ai-agents-routines-search/ai/provider';
import { search } from '../ai-agents-routines-search/search/engine';
import { viewerOfStore } from '../ai-agents-routines-search/shared/tables';

registerAiProvider(LOCAL_AI_PROVIDER);
registerLocalAiPanelSection();

let listed: string | undefined;

subscribeLocalAi((state) => {
  const option =
    state.enabled && state.status === 'ready' ? state.model : undefined;
  if (option?.optionId === listed) return;
  if (listed) unregisterExtraModel(listed);
  listed = option?.optionId;
  if (!option) return;
  const locale = getDemoStore().locale;
  registerExtraModel({
    id: option.optionId,
    name: localAiText(locale, 'modelName', { name: option.name }),
    group: localAiText(locale, 'modelGroup'),
    description: localAiText(locale, 'modelDescription'),
    supportsImages: false,
  });
});

detach(initLocalAi(), 'local AI start');

/**
 * `window.__MACRO_DEMO_LOCAL_AI__.ask(prompt)`: one local turn outside a chat,
 * for tests and diagnostics; resolves with its beats.
 */
async function ask(prompt: string): Promise<unknown[]> {
  const engine = localAiEngine();
  if (!engine) throw new Error(`local AI is ${localAiState().status}`);
  const store = getDemoStore();
  const viewerId = viewerOfStore(store);
  const { text, mentions } = readPrompt(prompt);
  const turn: AiTurn = {
    sessionId: 'local-ai-ask',
    prompt,
    text,
    mentions,
    intent: 'free-form',
    locale: store.locale,
    model: localAiState().model?.optionId ?? 'local',
    history: [],
    store,
    viewerId,
    now: new Date(),
    signal: new AbortController().signal,
    retrieve: (query, limit = 8) => search(store, viewerId, { query, limit }),
  };
  const beats: unknown[] = [];
  for await (const beat of answerLocally(
    turn,
    engine,
    localAiState().model?.name ?? engine.modelId,
    600_000
  ))
    beats.push(beat);
  return beats;
}

const debug = window.__MACRO_DEMO_LOCAL_AI__;
if (debug) Object.assign(debug, { ask });
