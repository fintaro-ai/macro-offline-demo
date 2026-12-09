/**
 * Live editing of a text file in the Code block: source code (`code`) and an
 * HTML page (`html`, source beside its rendered preview).
 *
 * The Code block holds its text in the host and saves what the visitor types,
 * so the agent is not a collaborator of a sync room here. It writes through
 * `code-bridge.ts`: each edit changes the adapter's own copy of the text
 * (`text-doc.ts`, one caret or selection per agent), and the whole text goes
 * to the open block as a frame, which shows it the way it shows text from
 * outside: no save, no request, no focus change. The agent's caret and
 * selection are drawn over the editor (`code-view.ts`), which also keeps the
 * place being written in view. What the visitor types goes back to the copy,
 * so the agent never writes over it. The file's stored text is written when
 * the run ends and on reset.
 *
 * Ops beyond the typed-text vocabulary of `text-doc.ts`:
 *
 * - `{ kind: 'preview' }` refreshes the preview of an HTML page with the text
 *   written so far (a page that reloaded on every key would flicker, so the
 *   plan says when a part of the page is ready).
 * - `{ kind: 'panel', title?, state?, lines?, append?, hide? }` shows or
 *   updates the scripted run output under the editor. `lines` are
 *   `{ text: LiveText, tone? }`; `append` adds to what is shown.
 */
import type { LiveCodeFrame, LivePanel, LivePanelLine } from '../code-bridge';
import {
  type AdapterEnv,
  type AgentSpec,
  type EditOp,
  type EditorAdapter,
  type LiveFileRef,
  type LiveSceneKind,
  type LiveText,
  type PresencePosition,
  pickText,
} from '../types';
import type { CodeViewPort } from './code-view';
import {
  adoptText,
  applyTextOp,
  createTextDoc,
  isTextOp,
  selectionOf,
  type TextDoc,
} from './text-doc';

/** What the adapter needs of the page and the demo; tests stand in for it. */
export type TextFileDeps = {
  port: CodeViewPort;
  publish(id: string, frame: LiveCodeFrame): void;
  clear(id: string): void;
  onVisitor(id: string, listener: (text: string) => void): () => void;
  surfaceMounted(id: string): boolean;
  /** The file exists in Drive and holds `seed`. */
  ensureFile(file: LiveFileRef, name: string, seed: string): Promise<void>;
  writeText(file: LiveFileRef, text: string): Promise<void>;
  showRoute(route: string): void;
  waitFor<T>(
    ready: () => T | undefined | null | false,
    options: { signal: AbortSignal; timeoutMs?: number }
  ): Promise<T>;
};

export type TextFileKind = Extract<LiveSceneKind, 'code' | 'html'>;

type PanelLineSpec = { text: LiveText; tone?: LivePanelLine['tone'] };

function isLiveText(value: unknown): value is LiveText {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as LiveText).de === 'string' &&
    typeof (value as LiveText).en === 'string'
  );
}

function isLineSpec(value: unknown): value is PanelLineSpec {
  return (
    typeof value === 'object' &&
    value !== null &&
    isLiveText((value as PanelLineSpec).text)
  );
}

const PANEL_STATES: readonly LivePanel['state'][] = [
  'running',
  'passed',
  'failed',
];

/** The panel an op leaves, from the one shown now. Pure; exported for tests. */
export function panelAfter(
  current: LivePanel | undefined,
  op: EditOp,
  locale: 'de' | 'en'
): LivePanel | undefined {
  if (op.hide === true) return undefined;
  const lines: LivePanelLine[] = Array.isArray(op.lines)
    ? (op.lines as unknown[]).filter(isLineSpec).map((line) => ({
        text: pickText(line.text, locale),
        tone: line.tone ?? 'info',
      }))
    : [];
  const state = PANEL_STATES.find((each) => each === op.state);
  return {
    title: isLiveText(op.title)
      ? pickText(op.title, locale)
      : (current?.title ?? ''),
    state: state ?? current?.state ?? 'running',
    lines:
      op.append === true || op.lines === undefined
        ? [...(current?.lines ?? []), ...lines]
        : lines,
  };
}

class TextFileAdapter implements EditorAdapter {
  private file: LiveFileRef | undefined;
  private seed = '';
  private doc: TextDoc = createTextDoc();
  private panel: LivePanel | undefined;
  private previewText = '';
  private shown = new Set<string>();
  private stopVisitor: (() => void) | undefined;

  constructor(
    readonly kind: TextFileKind,
    private readonly deps: TextFileDeps
  ) {}

  private remember(file: LiveFileRef, env: AdapterEnv): void {
    this.file = file;
    this.seed = file.seed ? pickText(file.seed, env.locale) : '';
    this.doc = createTextDoc(this.seed);
    this.panel = undefined;
    this.previewText = this.seed;
  }

  private frame(): LiveCodeFrame {
    return {
      text: this.doc.text,
      ...(this.kind === 'html'
        ? { preview: this.previewText, split: true }
        : {}),
      ...(this.panel ? { panel: this.panel } : {}),
    };
  }

  private publish(): void {
    if (this.file) this.deps.publish(this.file.id, this.frame());
  }

  async prepare(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.remember(file, env);
    await this.deps.ensureFile(
      file,
      pickText(file.name, env.locale),
      this.seed
    );
    this.publish();
  }

  async open(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.deps.showRoute(file.route({ touch: env.touch }));
    const { signal } = env;
    await this.deps.waitFor(() => this.deps.surfaceMounted(file.id), {
      signal,
      timeoutMs: 30_000,
    });
    // The frame is shown (the split of a page) before the editor is looked for.
    this.publish();
    await this.deps.waitFor(() => this.deps.port.ready(), {
      signal,
      timeoutMs: 30_000,
    });
    this.stopVisitor?.();
    this.stopVisitor = this.deps.onVisitor(file.id, (text) =>
      adoptText(this.doc, text)
    );
  }

  apply(op: EditOp, agent: AgentSpec, env: AdapterEnv): void {
    if (!this.file) return;
    if (op.kind === 'panel') {
      this.panel = panelAfter(this.panel, op, env.locale);
      this.publish();
      return;
    }
    if (op.kind === 'preview') {
      this.previewText = this.doc.text;
      this.publish();
      return;
    }
    if (!isTextOp(op.kind)) return;
    const effect = applyTextOp(this.doc, agent.id, op, env.locale);
    if (!effect) return;
    if (effect.change) this.publish();
    this.showCursor(agent, env);
    const selection = selectionOf(this.doc, agent.id);
    this.deps.port.reveal(selection.head);
  }

  /** The agent's caret or selection, looked up again as the text and the page change. */
  private showCursor(agent: AgentSpec, env: AdapterEnv): void {
    this.shown.add(agent.id);
    const selection = selectionOf(this.doc, agent.id);
    env.overlay.place(agent.id, {
      kind: selection.anchor === selection.head ? 'caret' : 'selection',
      rects: () => {
        const now = selectionOf(this.doc, agent.id);
        return this.deps.port.rects(
          Math.min(now.anchor, now.head),
          Math.max(now.anchor, now.head)
        );
      },
    });
  }

  presence(
    agent: AgentSpec,
    position: PresencePosition | undefined,
    env: AdapterEnv
  ): void {
    if (!position) {
      this.shown.delete(agent.id);
      env.overlay.place(agent.id, undefined);
      return;
    }
    const line = /^line:(\d+)(:end)?$/.exec(position.target);
    const op = line
      ? {
          kind: 'goto',
          line: Number(line[1]),
          ...(line[2] ? { at: 'end' } : {}),
        }
      : { kind: 'goto', to: position.target === 'start' ? 'start' : 'end' };
    if (applyTextOp(this.doc, agent.id, op, env.locale)) {
      this.showCursor(agent, env);
    }
  }

  async reset(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.remember(file, env);
    await this.deps.ensureFile(
      file,
      pickText(file.name, env.locale),
      this.seed
    );
    // The open block takes the seed, then loses its split and panel.
    this.deps.publish(file.id, { text: this.seed });
    this.deps.clear(file.id);
  }

  finish(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    for (const id of this.shown) env.overlay.place(id, undefined);
    this.shown.clear();
    this.stopVisitor?.();
    this.stopVisitor = undefined;
    // What was written stays: it is the file's text from now on.
    return this.deps.writeText(file, this.doc.text);
  }
}

/** The adapter of a text-file kind, over real or stand-in dependencies. */
export function createTextFileAdapter(
  kind: TextFileKind,
  deps: TextFileDeps
): EditorAdapter {
  return new TextFileAdapter(kind, deps);
}
