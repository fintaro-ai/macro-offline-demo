/**
 * The optional local AI (WebGPU): registers the local model as an AI
 * provider of the AI domain, adds its section to the demo controls, lists it in the model catalog while it is
 * ready, and starts WebGPU detection (which loads the model again when the
 * visitor had turned it on). Everything else lives in `src/demo/ai/`; the
 * model files are served from the visitor's folder by `ai/local/folder.ts`.
 */
import { initLocalAi, subscribeLocalAi } from '../../ai/local-model';
import { localAiText } from '../../ai/local/messages';
import { LOCAL_AI_PROVIDER } from '../../ai/local/provider';
import { registerLocalAiPanelSection } from '../../ai/ui/panel';
import { detach } from '../../runtime/timing';
import { getDemoStore } from '../../store/current';
import { registerAiProvider } from '../ai-agents-routines-search/ai/provider';
import {
  registerExtraModel,
  unregisterExtraModel,
} from '../ai-agents-routines-search/agents/models';

registerAiProvider(LOCAL_AI_PROVIDER);
registerLocalAiPanelSection();

let listed: string | undefined;

subscribeLocalAi((state) => {
  const option = state.enabled && state.status === 'ready' ? state.model : undefined;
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
