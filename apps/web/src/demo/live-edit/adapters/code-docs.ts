/**
 * The `code` adapter: the text-file adapter, plus the parallel scene's second
 * file. A scene has one `kind` and one `file`, so the scene that writes code
 * and its documentation at once cannot be told apart by the contract alone:
 * its main file is the code (`CODE_PARALLEL_FILE_ID`), and this adapter also
 * prepares the documentation note (a Markdown file) and hands every op of the
 * documentation agents (`CODE_PARALLEL_DOCS_AGENTS`) to the Markdown adapter.
 * Any other code scene goes straight to the text-file adapter.
 *
 * The parallel scene's route already shows both files side by side on a
 * desktop (two split panes, `/code/<id>/~/md/<id>`); a phone shows the code
 * alone, and `{ kind: 'show', file: 'code' | 'docs' }` switches the one pane
 * (a no-op elsewhere), so a scene can take a phone's visitor to where the
 * other agent writes.
 */
import {
  CODE_PARALLEL_DOCS_AGENTS,
  CODE_PARALLEL_DOCS_FILE,
  CODE_PARALLEL_FILE_ID,
} from '../scenes/code/ids';
import {
  type AdapterEnv,
  type AgentSpec,
  type EditOp,
  type EditorAdapter,
  type LiveFileRef,
  type PresencePosition,
  pickText,
} from '../types';
import { editorHolding, showRoute, waitFor } from './dom';

export type CodeDocsOptions = {
  /** The Markdown adapter for the documentation note; loaded on first use. */
  loadDocs: () => Promise<EditorAdapter>;
  /** Shows a route; the page's own by default. */
  showRoute?: (route: string) => void;
};

class CodeDocsAdapter implements EditorAdapter {
  readonly kind = 'code' as const;
  private docs: EditorAdapter | undefined;
  private paired = false;

  constructor(
    private readonly base: EditorAdapter,
    private readonly options: CodeDocsOptions
  ) {}

  private isParallel(file: LiveFileRef): boolean {
    return file.id === CODE_PARALLEL_FILE_ID;
  }

  private async docsAdapter(): Promise<EditorAdapter> {
    this.docs ??= await this.options.loadDocs();
    return this.docs;
  }

  private forAgent(agent: AgentSpec): EditorAdapter | undefined {
    if (!this.paired) return this.base;
    return CODE_PARALLEL_DOCS_AGENTS.includes(agent.id)
      ? this.docs
      : this.base;
  }

  async prepare(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.paired = this.isParallel(file);
    await this.base.prepare(file, env);
    if (this.paired) {
      await (await this.docsAdapter()).prepare(CODE_PARALLEL_DOCS_FILE, env);
    }
  }

  async open(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    await this.base.open(file, env);
    if (!this.paired || env.touch) return;
    const name = pickText(CODE_PARALLEL_DOCS_FILE.name, env.locale);
    await waitFor(() => editorHolding(name), {
      signal: env.signal,
      timeoutMs: 30_000,
    });
  }

  async apply(op: EditOp, agent: AgentSpec, env: AdapterEnv): Promise<void> {
    if (op.kind === 'show') {
      this.show(op.file === 'docs' ? 'docs' : 'code', env);
      return;
    }
    await this.forAgent(agent)?.apply(op, agent, env);
  }

  private show(which: 'code' | 'docs', env: AdapterEnv): void {
    if (!this.paired || !env.touch) return;
    const route =
      which === 'docs'
        ? CODE_PARALLEL_DOCS_FILE.route({ touch: true })
        : `/code/${CODE_PARALLEL_FILE_ID}`;
    (this.options.showRoute ?? showRoute)(route);
  }

  async presence(
    agent: AgentSpec,
    position: PresencePosition | undefined,
    env: AdapterEnv
  ): Promise<void> {
    await this.forAgent(agent)?.presence(agent, position, env);
  }

  async reset(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    this.paired = this.isParallel(file);
    await this.base.reset(file, env);
    if (this.paired) {
      await (await this.docsAdapter()).reset(CODE_PARALLEL_DOCS_FILE, env);
    }
  }

  async finish(file: LiveFileRef, env: AdapterEnv): Promise<void> {
    await this.base.finish(file, env);
    if (this.paired) await this.docs?.finish(CODE_PARALLEL_DOCS_FILE, env);
  }
}

/** The one adapter of the `code` kind. */
export function createCodeDocsAdapter(
  base: EditorAdapter,
  options: CodeDocsOptions
): EditorAdapter {
  return new CodeDocsAdapter(base, options);
}
