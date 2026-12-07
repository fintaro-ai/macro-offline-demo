/**
 * The tools that act: one per command of the live agent's catalogue
 * (`agent/commands`). The catalogue is the only list of what can be done; a
 * tool's name, description and input schema are derived from its command,
 * and a call plays the command's scenes, so the visitor sees the agent's
 * cursor do it.
 */
import { inEnglish, t } from '@app/lib/i18n';
import type {
  AgentCommand,
  Choice,
  CommandParams,
  CommandWorld,
  ParamSpec,
} from '../agent/core/catalogue';
import { findDate, isoDay, parseIsoDay } from '../agent/core/dates';
import { findChoice, foldText, normalizeText } from '../agent/core/matcher';
import { bootPersona } from '../agent/persona/current';
import { personaParams } from '../agent/persona/persona';
import { detach } from '../runtime/timing';
import { type CheckedInput, checkInput, ToolInputError } from './input';
import type {
  DemoTool,
  ToolInputSchema,
  ToolOutcome,
  ToolProperty,
} from './types';

/** How a played command ended. */
export type PerformResult = {
  /**
   * `nothing-to-do`: the page already was as asked. `busy`: the agent is
   * showing the visitor something else, so nothing was started.
   */
  status: 'done' | 'failed' | 'stopped' | 'nothing-to-do' | 'busy';
  /** What the agent said it does, in English. */
  reply: string;
  /** The step that failed, when one did. */
  error?: string;
};

/** What the tools need from the live agent (`agent-bridge.ts` provides it). */
export type AgentBridge = {
  /** The agent is playing something right now. */
  busy: () => boolean;
  /** Stops what the agent is playing. */
  stop: () => Promise<void>;
  /** The catalogue's commands on this layout. */
  commands: () => readonly AgentCommand[];
  /** What the commands' choice parameters can name right now. */
  world: () => CommandWorld;
  now: () => Date;
  /** Plays a command; resolves once the cursor has finished. */
  perform: (
    command: AgentCommand,
    params: CommandParams
  ) => Promise<PerformResult>;
  /**
   * True when playing the command with these parameters reloads the page
   * (a language switch): its end cannot be reported from this page.
   */
  reloads: (command: AgentCommand, params: CommandParams) => boolean;
};

/** Asks the visitor in the page; resolves false when they decline. */
export type ConfirmAction = (
  request: { action: string; details: readonly string[] },
  signal: AbortSignal
) => Promise<boolean>;

/**
 * Words of a command id that say it sends something to other people or
 * removes something (`post-in-channel`, `reply-to-mail`, `delete-task`).
 * The visitor confirms each call of such a command in the page, and agents
 * see `consequentialHint`. Going by the words covers a command from the
 * moment the catalogue gains it.
 */
const CONSEQUENTIAL_WORDS: ReadonlySet<string> = new Set([
  'post',
  'send',
  'reply',
  'answer',
  'forward',
  'invite',
  'share',
  'publish',
  'delete',
  'remove',
  'archive',
  'trash',
]);

/** Whether a command sends or removes something. */
export function isConsequential(command: AgentCommand): boolean {
  return command.id.split('-').some((word) => CONSEQUENTIAL_WORDS.has(word));
}

/** Ids that read well as enum values: `tasks`, `branding-studio`, `de`. */
const PLAIN_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_ENUM_VALUES = 40;
const MAX_NAMES_IN_DESCRIPTION = 8;
const MAX_TEXT_LENGTH = 200;
const MAX_PARAM_DESCRIPTION = 150;
const MAX_EXAMPLES = 2;

/** `create-task` → `create_task`. */
export function commandToolName(command: AgentCommand): string {
  return command.id.replaceAll('-', '_');
}

function english(read: () => string): string {
  return inEnglish(read);
}

function cut(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Whether a choice parameter's ids can be offered as an enum. */
function hasPlainIds(choices: readonly Choice[]): boolean {
  return (
    choices.length > 0 &&
    choices.length <= MAX_ENUM_VALUES &&
    choices.every((choice) => PLAIN_ID.test(choice.id))
  );
}

function paramProperty(param: ParamSpec, world: CommandWorld): ToolProperty {
  const label = english(() => t(param.labelKey));

  if (param.kind === 'date') {
    return {
      type: 'string',
      description: `${label}: a day as YYYY-MM-DD, or words like "tomorrow" or "Friday".`,
      maxLength: 40,
    };
  }
  if (param.kind === 'text') {
    return {
      type: 'string',
      description: `${label}: the text itself, in the user's words.`,
      maxLength: MAX_TEXT_LENGTH,
    };
  }

  const choices = world[param.source] ?? [];
  if (hasPlainIds(choices)) {
    return {
      type: 'string',
      description: `${label}.`,
      enum: choices.map((choice) => choice.id),
    };
  }

  // Ids that are not words (user ids, generated kit ids): named by label.
  const names = choices
    .slice(0, MAX_NAMES_IN_DESCRIPTION)
    .map((choice) => choice.label);
  const more = choices.length > names.length ? ', …' : '';
  return {
    type: 'string',
    description: cut(
      `${label}, by name: ${names.join(', ')}${more}.`,
      MAX_PARAM_DESCRIPTION
    ),
    maxLength: 120,
  };
}

/** The schema of a command's parameters, for what `world` holds right now. */
export function commandInputSchema(
  command: AgentCommand,
  world: CommandWorld
): ToolInputSchema {
  return {
    type: 'object',
    properties: Object.fromEntries(
      command.params.map((param) => [param.name, paramProperty(param, world)])
    ),
    required: command.params
      .filter((param) => param.required)
      .map((param) => param.name),
    additionalProperties: false,
  };
}

/** Titles and examples name the brand's persona (`{{name}}`). */
const named = () => personaParams(bootPersona());

function commandDescription(command: AgentCommand, consequential: boolean) {
  const title = english(() => t(command.titleKey, named()));
  const examples = command.exampleKeys
    .slice(0, MAX_EXAMPLES)
    .map((key) => `"${english(() => t(key, named()))}"`);

  return [
    `${title}.`,
    "The page's live agent does it visibly, with its own cursor, the way a person would; the call returns when it has finished.",
    consequential
      ? 'The user is asked to confirm in the page before anything is sent.'
      : '',
    examples.length > 0 ? `What users ask for: ${examples.join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function choiceOf(
  param: ParamSpec & { kind: 'choice' },
  text: string,
  world: CommandWorld
): string {
  const choices = world[param.source] ?? [];
  const byId = choices.find((choice) => choice.id === text);
  if (byId) return byId.id;

  const folded = normalizeText(text);
  const byLabel = choices.find(
    (choice) => normalizeText(choice.label) === folded
  );
  const found = byLabel ?? findChoice(folded, choices)?.choice;
  if (found) return found.id;

  const names = choices
    .slice(0, MAX_NAMES_IN_DESCRIPTION)
    .map((choice) => choice.label);
  throw new ToolInputError(
    `"${param.name}" names nothing the page has. Known: ${names.join(', ')}.`
  );
}

function dayOf(name: string, text: string, now: Date): string {
  const day = parseIsoDay(text) ?? findDate(foldText(text), now)?.date;
  if (!day) {
    throw new ToolInputError(
      `"${name}" must be a day as YYYY-MM-DD, or words like "tomorrow".`
    );
  }
  return isoDay(day);
}

/**
 * The command's parameters from checked arguments: a choice's id (given as
 * its id, its label or one of its names), a day as `2026-12-04`, or the text.
 */
export function commandParams(
  command: AgentCommand,
  input: CheckedInput,
  world: CommandWorld,
  now: Date
): CommandParams {
  const params: Record<string, string | undefined> = {};
  for (const param of command.params) {
    const value = input[param.name];
    if (typeof value !== 'string') continue;

    if (param.kind === 'choice') {
      params[param.name] = choiceOf(param, value, world);
    } else if (param.kind === 'date') {
      params[param.name] = dayOf(param.name, value, now);
    } else {
      params[param.name] = value;
    }
  }
  return params;
}

function outcomeOf(result: PerformResult): ToolOutcome {
  if (result.status === 'done') {
    return { ok: true, text: `Done. ${result.reply}`, data: result };
  }
  if (result.status === 'nothing-to-do') {
    return {
      ok: true,
      text: `Nothing to do: the page already is as asked. ${result.reply}`,
      data: result,
    };
  }
  if (result.status === 'busy') {
    return {
      ok: false,
      text: 'Not started: the live agent is showing the user something else right now. Try again once get_current_view says the live agent is available.',
      data: result,
    };
  }
  if (result.status === 'stopped') {
    return {
      ok: false,
      text: 'Stopped: the user stopped the live agent before it finished. Ask them before trying again.',
      data: result,
    };
  }
  return {
    ok: false,
    text: `Not finished: the live agent could not complete a step (${result.error ?? 'unknown step'}). Use get_current_view to see where the page is, then try again or ask the user to do it.`,
    data: result,
  };
}

function detailsOf(
  command: AgentCommand,
  params: CommandParams,
  world: CommandWorld
): string[] {
  return command.params.flatMap((param) => {
    const value = params[param.name];
    if (!value) return [];
    const shown =
      param.kind === 'choice'
        ? (world[param.source]?.find((choice) => choice.id === value)?.label ??
          value)
        : value;
    return [`${t(param.labelKey)}: ${shown}`];
  });
}

function commandTool(
  command: AgentCommand,
  bridge: AgentBridge,
  confirm: ConfirmAction
): DemoTool {
  const consequential = isConsequential(command);
  const inputSchema = commandInputSchema(command, bridge.world());

  return {
    name: commandToolName(command),
    title: english(() => t(command.titleKey, named())),
    description: commandDescription(command, consequential),
    kind: 'action',
    inputSchema,
    consequential,
    untrustedContent: false,
    run: async (input, signal) => {
      // The world may have changed since the schema was built: check against
      // the commands and choices of this moment.
      const current = bridge
        .commands()
        .find((candidate) => candidate.id === command.id);
      if (!current) {
        return {
          ok: false,
          text: 'The live agent does not offer this action on this layout.',
        };
      }
      const world = bridge.world();
      const params = commandParams(
        current,
        checkInput(commandInputSchema(current, world), input),
        world,
        bridge.now()
      );

      if (consequential) {
        const allowed = await confirm(
          {
            action: t(current.titleKey, named()),
            details: detailsOf(current, params, world),
          },
          signal
        );
        if (!allowed) {
          return {
            ok: false,
            text: 'Declined: the user did not allow this action in the page. Do not try again unless they ask for it.',
          };
        }
      }
      if (signal.aborted) {
        return { ok: false, text: 'Cancelled before the live agent started.' };
      }

      if (bridge.reloads(current, params)) {
        const reply = english(() => t(current.titleKey, named()));
        // Not awaited: the page is gone before the run could report its end.
        detach(bridge.perform(current, params), 'the live agent run');
        return {
          ok: true,
          text: `Started: ${reply}. The page reloads within a few seconds and registers its tools again; call get_current_view afterwards to check.`,
        };
      }
      // An agent that cancels its call takes the cursor off the page too.
      const cancel = () => detach(bridge.stop(), 'the live agent stop');
      signal.addEventListener('abort', cancel, { once: true });
      try {
        return outcomeOf(await bridge.perform(current, params));
      } finally {
        signal.removeEventListener('abort', cancel);
      }
    },
  };
}

/** One tool per command of the catalogue the agent offers on this layout. */
export function createCommandTools(
  bridge: AgentBridge,
  confirm: ConfirmAction
): DemoTool[] {
  return bridge
    .commands()
    .map((command) => commandTool(command, bridge, confirm));
}
