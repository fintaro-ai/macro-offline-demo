/**
 * Live editing: what a scene, an agent, a plan and an editor adapter are.
 * Pure types and two tiny helpers, so the registry (data for the gallery),
 * the session, the adapters and the tests all read one vocabulary.
 *
 * A scene is data: which file opens, which agents write into it and what each
 * of them does, in order. An adapter knows one kind of editor (Markdown, a
 * sheet, code, …) and turns the session's operations into edits that the real
 * editor in the page shows while the visitor watches.
 */
import type { TranslationKey } from '@app/lib/i18n';

/** The kinds of file a scene can edit; each needs an adapter (`registry.ts`). */
export const LIVE_SCENE_KINDS = [
  'markdown',
  'sheet',
  'code',
  'canvas',
  'slides',
  'form',
  'database',
  'email',
  'html',
  'channel',
  'document',
  'task',
  'calendar',
  /** A scene that works in several files of different kinds at once (`scenes/showcase/`). */
  'team',
] as const;
export type LiveSceneKind = (typeof LIVE_SCENE_KINDS)[number];

/** Text that goes into the world: the world's language picks one. */
export type LiveText = { de: string; en: string };
export type LiveLocale = keyof LiveText;

/** Colour tokens an agent can wear (`presence-model.ts` maps them to colours). */
export const AGENT_COLORS = [
  'blue',
  'green',
  'orange',
  'violet',
  'rose',
  'teal',
] as const;
export type AgentColor = (typeof AGENT_COLORS)[number];

/** What an agent is for; each has a label in the interface (`demoLiveEdit.role*`). */
export const AGENT_ROLES = [
  'writer',
  'editor',
  'analyst',
  'coder',
  'designer',
  'researcher',
  'reviewer',
] as const;
export type AgentRole = (typeof AGENT_ROLES)[number];

export type AgentSpec = {
  /** Unique within the scene; names the agent's timeline. */
  id: string;
  /** Shown in the chips and on the cursor flag: a given name, never translated. */
  name: string;
  color: AgentColor;
  role: AgentRole;
  /**
   * The world account the agent's writes are attributed to (history, blame),
   * if it is one. Without it the adapter uses a stand-in account of its own.
   */
  userId?: string;
};

/** A point or area an agent shows presence at; the adapter decides what it means. */
export type PresencePosition = {
  /** Adapter-specific anchor: a block id, a cell reference, a line number. */
  target: string;
  /** Offset inside the target (characters, columns), if it has one. */
  offset?: number;
  /** Length of the selection from `offset`. */
  length?: number;
};

/**
 * One edit. `insert` and `delete` are the two the session produces from typed
 * text (always at the end of `target`, where an agent that types is); every
 * other kind is the adapter's own (`block`, `cell`, `line`, …).
 */
export type EditOp =
  | { kind: 'insert'; target: string; text: string }
  | { kind: 'delete'; target: string; count: number }
  | { kind: string; [field: string]: unknown };

/**
 * How an agent types: calm for prose, brisk for code and data, `stream` for a
 * model's own output: whole lines (long ones in pieces) at a time, no slips.
 */
export type TypingPace = 'calm' | 'brisk' | 'stream';

/** One step of an agent's timeline. */
export type PlanStep =
  /** Nothing for a while (script milliseconds, divided by the speed). */
  | { kind: 'wait'; ms: number }
  /** What the agent is doing, for the chip ("reads the brief"). */
  | { kind: 'status'; text: LiveText }
  /** Moves the agent's cursor or selection without editing. */
  | { kind: 'move'; position: PresencePosition }
  /** An atomic edit of the adapter's kind. */
  | { kind: 'op'; op: EditOp }
  /** Text typed into `target` at human cadence; may slip and correct itself. */
  | {
      kind: 'type';
      target: string;
      text: LiveText;
      pace?: TypingPace;
      /** False types without slips (data, code that must stay exact). */
      slips?: boolean;
    };

/** What one agent does and when it starts. */
export type AgentTimeline = {
  agent: string;
  /** Script milliseconds after the scene starts (parallel) or after the previous agent ends. */
  startDelayMs?: number;
  steps: readonly PlanStep[];
};

/** The file a scene edits. */
export type LiveFileRef = {
  /** Stable in every run and language: an id of the world, or the file the scene creates. */
  id: string;
  /** The file type, as the app names it (`md`, `xlsx`, `py`, …). */
  fileType: string;
  /** What the file is called in the world. */
  name: LiveText;
  /** The scene creates the file (and restores it on reset) instead of finding it. */
  created: boolean;
  /**
   * What a created file holds before the agents write, if more than its name
   * (the Markdown adapter: Markdown text whose first line is the heading `# <name>`;
   * the default is just that heading). Optional and adapter-specific.
   */
  seed?: LiveText;
  /** The route that shows the file; a phone often opens a file on its own. */
  route: (env: { touch: boolean }) => string;
};

export type LiveScene = {
  id: string;
  kind: LiveSceneKind;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
  /** The agents the scene knows, in the order `demo-live-agents=n` takes them. */
  agents: readonly AgentSpec[];
  /** Timelines by agent; `agents` limits which ones play. */
  timelines: readonly AgentTimeline[];
  file: LiveFileRef;
  /** Agents write at the same time; otherwise one after the other. */
  parallel: boolean;
  /** Fewest agents that still make sense (1 by default). */
  minAgents?: number;
};

/** What an adapter sees of the session: nothing it could use to leave the page. */
export type AdapterEnv = {
  locale: LiveLocale;
  touch: boolean;
  /** Aborts when the run stops; waits inside the adapter should end with it. */
  signal: AbortSignal;
  /** Draws agent cursors and selections over the page (`presence-model.ts`). */
  overlay: PresenceOverlay;
};

/** A rectangle in window coordinates. */
export type Rect = { left: number; top: number; width: number; height: number };

/** Where an agent's cursor or selection is drawn, asked for again as the page moves. */
export type OverlayAnchor = {
  /** One rect: a caret; several: a selection or a cell. */
  rects: () => readonly Rect[];
  kind: 'caret' | 'selection' | 'box';
  /**
   * Where a caret's name flag sits: `above` (the default) covers the end of the
   * line over it; `after` sits behind the caret on its own line, for a caret at
   * the end of its text, where nothing is covered. Falls back to `above` where
   * the window has no room behind the caret.
   */
  flag?: 'above' | 'after';
};

/** The overlay an adapter uses to draw an agent's cursor and selection. */
export type PresenceOverlay = {
  place(agentId: string, anchor: OverlayAnchor | undefined): void;
};

/**
 * One editor kind. Every method may be async; the session awaits them in
 * order for the file's preparation and open, and applies edits one at a time
 * per agent. None may send a request: edits go to the demo's own backend
 * (the store) and the editor shows them the way it shows a collaborator's.
 */
export interface EditorAdapter {
  readonly kind: LiveSceneKind;
  /**
   * Makes the file exist and hold its seed. Idempotent: a file that exists is
   * restored to its seed, so a second run never doubles content.
   */
  prepare(file: LiveFileRef, env: AdapterEnv): Promise<void>;
  /** Shows the file in the real app and resolves once its editor is on screen. */
  open(file: LiveFileRef, env: AdapterEnv): Promise<void>;
  /** Applies one edit as `agent`. */
  apply(op: EditOp, agent: AgentSpec, env: AdapterEnv): void | Promise<void>;
  /** Shows `agent`'s cursor or selection; `undefined` hides it. */
  presence(
    agent: AgentSpec,
    position: PresencePosition | undefined,
    env: AdapterEnv
  ): void | Promise<void>;
  /** Restores the seed; the editor, if open, shows the file as before the run. */
  reset(file: LiveFileRef, env: AdapterEnv): Promise<void>;
  /** The run ended (done or stopped): drop what the adapter holds. */
  finish(file: LiveFileRef, env: AdapterEnv): void | Promise<void>;
}

export type EditorAdapterLoader = () => Promise<EditorAdapter>;

/** The text of a `LiveText` in the world's language. */
export function pickText(text: LiveText, locale: LiveLocale): string {
  return text[locale];
}

/** `insert`: text added at the end of `target`. */
export function isInsertOp(
  op: EditOp
): op is { kind: 'insert'; target: string; text: string } {
  return (
    op.kind === 'insert' &&
    typeof op.target === 'string' &&
    typeof op.text === 'string'
  );
}

/** `delete`: `count` characters taken off the end of `target`. */
export function isDeleteOp(
  op: EditOp
): op is { kind: 'delete'; target: string; count: number } {
  return (
    op.kind === 'delete' &&
    typeof op.target === 'string' &&
    typeof op.count === 'number'
  );
}
