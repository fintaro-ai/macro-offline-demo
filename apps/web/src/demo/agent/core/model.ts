/**
 * The optional local model's part in understanding a request: the prompt
 * that lists the catalogue, and the check of what the model answers. The
 * model only proposes; nothing runs unless the command exists and every
 * parameter is one the catalogue allows. Pure.
 */
import { z } from 'zod';
import type {
  AgentCommand,
  CommandParams,
  CommandWorld,
  ParamSpec,
} from './catalogue';
import { findDate, isoDay, parseIsoDay } from './dates';
import { findChoice, foldText, normalizeText } from './matcher';

const MAX_TEXT_LENGTH = 200;
const MAX_CHOICES_IN_PROMPT = 24;

const answerSchema = z.object({
  command: z.string(),
  params: z.record(z.string(), z.unknown()).optional(),
});

function describeParam(param: ParamSpec, world: CommandWorld): string {
  const need = param.required ? 'required' : 'optional';
  if (param.kind === 'date') return `${param.name} (${need}, YYYY-MM-DD)`;
  if (param.kind === 'text') return `${param.name} (${need}, text)`;

  const ids = (world[param.source] ?? [])
    .slice(0, MAX_CHOICES_IN_PROMPT)
    .map((choice) => `${choice.id}=${choice.label}`)
    .join(', ');
  return `${param.name} (${need}, one of: ${ids})`;
}

/** The chat messages that ask the model for one command as JSON. */
export function buildModelPrompt(
  request: string,
  commands: readonly AgentCommand[],
  world: CommandWorld,
  now: Date
): { role: 'system' | 'user'; content: string }[] {
  const lines = commands.map((command) => {
    const params = command.params
      .map((param) => describeParam(param, world))
      .join('; ');
    return `- ${command.id}: ${params || 'no parameters'}`;
  });

  const system = [
    'You choose one command for a request written in German or English.',
    'Answer with JSON only: {"command": "<id>", "params": {"<name>": "<value>"}}.',
    'Use only the ids and values listed. If nothing fits, answer {"command": "none"}.',
    `Today is ${isoDay(now)}.`,
    'Commands:',
    ...lines,
  ].join('\n');

  return [
    { role: 'system', content: system },
    { role: 'user', content: request },
  ];
}

/**
 * The JSON Schema an answer must fit, for models that constrain their output
 * (Claude's `output_config.format`, Chrome's `responseConstraint`): a command
 * id of the catalogue or `none`, and string parameters by name. Which
 * parameters a command needs and which values they take is still checked by
 * `readModelAnswer`; the schema only keeps the answer readable.
 */
export function commandAnswerSchema(commands: readonly AgentCommand[]): {
  type: 'object';
  properties: Record<string, object>;
  required: string[];
  additionalProperties: false;
} {
  const names = [
    ...new Set(
      commands.flatMap((command) => command.params.map((p) => p.name))
    ),
  ];
  return {
    type: 'object',
    properties: {
      command: {
        type: 'string',
        enum: [...commands.map((command) => command.id), 'none'],
      },
      params: {
        type: 'object',
        properties: Object.fromEntries(
          names.map((name) => [name, { type: 'string' }])
        ),
        additionalProperties: false,
      },
    },
    required: ['command'],
    additionalProperties: false,
  };
}

function readParam(
  param: ParamSpec,
  value: unknown,
  world: CommandWorld,
  now: Date
): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const text = value.trim();

  if (param.kind === 'text') return text.slice(0, MAX_TEXT_LENGTH);
  if (param.kind === 'date') {
    const day = parseIsoDay(text) ?? findDate(foldText(text), now)?.date;
    return day ? isoDay(day) : undefined;
  }

  const choices = world[param.source] ?? [];
  const byId = choices.find((choice) => choice.id === text);
  return byId?.id ?? findChoice(normalizeText(text), choices)?.choice.id;
}

/**
 * What the model's answer means, or undefined when it is not valid JSON,
 * names no command of the catalogue, or leaves a required parameter without
 * an allowed value.
 */
export function readModelAnswer(
  answer: string,
  commands: readonly AgentCommand[],
  world: CommandWorld,
  now: Date
): { command: AgentCommand; params: CommandParams } | undefined {
  const start = answer.indexOf('{');
  const end = answer.lastIndexOf('}');
  if (start === -1 || end <= start) return undefined;

  let json: unknown;
  try {
    json = JSON.parse(answer.slice(start, end + 1));
  } catch {
    return undefined;
  }

  const parsed = answerSchema.safeParse(json);
  if (!parsed.success) return undefined;

  const command = commands.find((entry) => entry.id === parsed.data.command);
  if (!command) return undefined;

  const params: Record<string, string | undefined> = {};
  for (const param of command.params) {
    const value = readParam(
      param,
      parsed.data.params?.[param.name],
      world,
      now
    );
    if (value === undefined && param.required) return undefined;
    params[param.name] = value;
  }
  return { command, params };
}
