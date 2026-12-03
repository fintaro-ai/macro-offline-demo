/**
 * The commands the agent performs on request: what selects each one, the
 * parameters it takes and the scenes it plays. Pure types; the catalogue
 * itself is `commands/index.ts`.
 */
import type { TranslationKey } from '@app/lib/i18n';
import type { AgentScene, ScriptContext } from './script';

/** Something a request can name: an area, a person, a brand, a chapter. */
export type Choice = {
  id: string;
  /** Shown back to the visitor. */
  label: string;
  /**
   * What people call it, in German and English. Matched as whole words after
   * normalization; a trailing `*` matches any ending (`aufgabe*`).
   */
  names: readonly string[];
};

/** The things requests can name right now, by source (`people`, `areas`, …). */
export type CommandWorld = Readonly<Record<string, readonly Choice[]>>;

type ParamBase = {
  name: string;
  /** What the parameter is called when the agent asks for it. */
  labelKey: TranslationKey;
  required?: boolean;
};

export type ChoiceParam = ParamBase & {
  kind: 'choice';
  /** The key of the choices in the `CommandWorld`. */
  source: string;
};

export type DateParam = ParamBase & { kind: 'date' };

/** Free text: quoted, after a colon, or after one of the cue words. */
export type TextParam = ParamBase & {
  kind: 'text';
  cues?: readonly string[];
};

export type ParamSpec = ChoiceParam | DateParam | TextParam;

/** A choice's id, a day as `2026-12-04`, or the text itself. */
export type CommandParams = Readonly<Record<string, string | undefined>>;

export type AgentCommand = {
  id: string;
  titleKey: TranslationKey;
  /** Requests that select it, offered as suggestions. */
  exampleKeys: readonly TranslationKey[];
  /**
   * Every group must be found in the request; a group lists synonyms in
   * German and English (`*` as in `Choice.names`). No group at all means the
   * command is selected by its required parameters alone.
   */
  keywords: readonly (readonly string[])[];
  /** Words that make the command more likely without being required. */
  hints?: readonly string[];
  params: readonly ParamSpec[];
  /** False keeps the command off touch layouts. */
  touch: boolean;
  /** The agent's short answer before it starts. */
  reply: (params: CommandParams, context: CommandContext) => string;
  build: (params: CommandParams, context: CommandContext) => AgentScene[];
};

export type CommandContext = ScriptContext & {
  world: CommandWorld;
  /** The label of a choice, for replies. */
  label: (source: string, id: string | undefined) => string;
};

/** The choices of one source, read from the world when a request comes in. */
export type ChoiceSource = (context: ScriptContext) => readonly Choice[];

/**
 * The commands one file adds to the catalogue, with the sources their choice
 * parameters name beside the built-in ones (`areas`, `people`, `brands`,
 * `locales`, `chapters`). A source's key is unique across the catalogue.
 */
export type CommandGroup = {
  commands: readonly AgentCommand[];
  sources?: Readonly<Record<string, ChoiceSource>>;
};
