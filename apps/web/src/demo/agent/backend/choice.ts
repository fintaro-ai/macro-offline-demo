/**
 * Which model, if any, the live agent asks when it chooses a command: the
 * scripted matcher alone (the default, plus the local WebGPU model when it is
 * turned on in its own section), Chrome's built-in model, or Claude through
 * an API key the presenter enters (`key.ts`). Remembered per viewer in
 * localStorage under the demo's prefix, with no secret in it. Whatever the
 * choice, the agent plays the chosen command with the same driver, steps
 * and cursor as the scripted tour; a model only picks from the catalogue.
 */
import {
  DEFAULT_MODEL,
  MODEL_PRETTYNAME,
  Model,
  type TModel,
} from '@core/component/AI/constant/model';
import { createSignal } from 'solid-js';
import { DEMO_STORAGE_PREFIX } from '../../store/meta';

export const LIVE_AGENT_BACKENDS = ['scripted', 'chrome', 'anthropic'] as const;
export type LiveAgentBackendId = (typeof LIVE_AGENT_BACKENDS)[number];

/** The Claude models the presenter can pick, from the app's catalogue. */
export const LIVE_AGENT_CLAUDE_MODELS: readonly TModel[] = [
  DEFAULT_MODEL,
  Model.opus55,
  Model.haiku55,
].filter((model, index, all) => all.indexOf(model) === index);

export const LIVE_AGENT_BACKEND_STORAGE_KEY = `${DEMO_STORAGE_PREFIX}live-agent-backend`;

export type LiveAgentBackendChoice = {
  backend: LiveAgentBackendId;
  /** A `provider/model` id of `LIVE_AGENT_CLAUDE_MODELS`. */
  claudeModel: TModel;
};

const DEFAULT_CHOICE: LiveAgentBackendChoice = {
  backend: 'scripted',
  claudeModel: DEFAULT_MODEL,
};

function isBackend(value: unknown): value is LiveAgentBackendId {
  return LIVE_AGENT_BACKENDS.some((backend) => backend === value);
}

function isClaudeModel(value: unknown): value is TModel {
  return LIVE_AGENT_CLAUDE_MODELS.some((model) => model === value);
}

/** The stored choice, or the default for anything unreadable. */
export function readBackendChoice(): LiveAgentBackendChoice {
  try {
    const raw = localStorage.getItem(LIVE_AGENT_BACKEND_STORAGE_KEY);
    if (!raw) return DEFAULT_CHOICE;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_CHOICE;
    const backend = 'backend' in parsed ? parsed.backend : undefined;
    const claudeModel =
      'claudeModel' in parsed ? parsed.claudeModel : undefined;
    return {
      backend: isBackend(backend) ? backend : DEFAULT_CHOICE.backend,
      claudeModel: isClaudeModel(claudeModel)
        ? claudeModel
        : DEFAULT_CHOICE.claudeModel,
    };
  } catch {
    return DEFAULT_CHOICE;
  }
}

const [choice, setChoiceSignal] = createSignal(readBackendChoice());

/** The current choice; reactive. */
export function backendChoice(): LiveAgentBackendChoice {
  return choice();
}

export function setBackendChoice(next: Partial<LiveAgentBackendChoice>): void {
  const merged = { ...choice(), ...next };
  if (!isBackend(merged.backend) || !isClaudeModel(merged.claudeModel)) return;
  setChoiceSignal(merged);
  try {
    localStorage.setItem(
      LIVE_AGENT_BACKEND_STORAGE_KEY,
      JSON.stringify(merged)
    );
  } catch {
    // Without storage the choice lasts as long as the page.
  }
}

/** The model id the Messages API takes: the catalogue id without its provider. */
export function claudeApiModel(model: TModel): string {
  return model.replace(/^anthropic\//, '');
}

/** The model's name as the app's model picker writes it. */
export function claudeModelName(model: TModel): string {
  return `Claude ${MODEL_PRETTYNAME[model]}`;
}
