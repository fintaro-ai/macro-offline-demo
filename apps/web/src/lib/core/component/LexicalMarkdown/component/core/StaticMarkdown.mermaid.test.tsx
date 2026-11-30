import { render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setMermaidWorkerFactory } from '../../../../../workers/mermaid/client';
import { InProcessMermaidWorker } from '../../../../../workers/mermaid/in-process-worker';
import { StaticMarkdown, StaticMarkdownContext } from './StaticMarkdown';

const state = vi.hoisted(() => ({ enabled: false }));
const mermaid = vi.hoisted(() => ({
  initialize: vi.fn(),
  parse: vi.fn(),
  render: vi.fn(),
  mermaidAPI: { getDiagramFromText: vi.fn() },
}));

vi.mock('mermaid', () => ({ default: mermaid }));
vi.mock('@core/constant/featureFlags', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@core/constant/featureFlags')>();
  return {
    ...actual,
    get ENABLE_MERMAID_PREVIEW() {
      return state.enabled;
    },
  };
});

const FENCE = '```mermaid\ngraph TD\n  A-->B\n```';

function renderMarkdown() {
  return render(() => (
    <StaticMarkdownContext>
      <StaticMarkdown markdown={FENCE} />
    </StaticMarkdownContext>
  ));
}

describe('mermaid code blocks in static markdown', () => {
  // The worker draws in this thread, so the renderer mock sees every call.
  beforeEach(() => setMermaidWorkerFactory(() => new InProcessMermaidWorker()));
  afterEach(() => setMermaidWorkerFactory(undefined));

  beforeEach(() => {
    state.enabled = false;
    mermaid.render.mockReset();
    mermaid.parse.mockReset();
    mermaid.mermaidAPI.getDiagramFromText.mockReset();
    mermaid.mermaidAPI.getDiagramFromText.mockResolvedValue({
      type: 'flowchart-v2',
      db: {
        getVertices: () => new Map([['A', { text: 'A' }]]),
        getEdges: () => [],
      },
    });
  });

  it('stay ordinary code blocks while the flag is off', async () => {
    const view = renderMarkdown();
    await waitFor(() =>
      expect(view.container.querySelector('pre')).not.toBeNull()
    );
    expect(screen.queryByRole('switch', { name: 'Preview' })).toBeNull();
    expect(view.container.querySelector('img')).toBeNull();
    expect(mermaid.render).not.toHaveBeenCalled();
  });

  it('draw the diagram as an image while the flag is on', async () => {
    state.enabled = true;
    mermaid.render.mockResolvedValue({ svg: '<svg width="10" height="10"/>' });
    const view = renderMarkdown();
    const image = await waitFor(() => {
      const found = view.container.querySelector('img');
      expect(found).not.toBeNull();
      return found as HTMLImageElement;
    });
    expect(image.alt).toBe('Mermaid diagram');
    expect(image.src.startsWith('data:image/svg+xml')).toBe(true);
    expect(view.container.querySelector('pre')).toBeNull();
    expect(view.container.querySelector('svg[id^="macro-mermaid"]')).toBeNull();
  });

  it('keeps the code and says what is wrong when the diagram has a syntax error', async () => {
    state.enabled = true;
    // The renderer's parser reports a syntax error before drawing starts.
    mermaid.mermaidAPI.getDiagramFromText.mockRejectedValue(
      new Error("Parse error on line 2:\nExpecting 'SEMI', got 'EOF'")
    );
    const view = renderMarkdown();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(
      "Syntax error on line 2: Expecting 'SEMI', got 'EOF'"
    );
    expect(view.container.querySelector('pre')).not.toBeNull();
    expect(view.container.querySelector('img')).toBeNull();
  });
});
