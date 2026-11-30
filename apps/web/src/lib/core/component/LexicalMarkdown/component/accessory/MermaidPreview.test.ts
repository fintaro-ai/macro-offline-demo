import { createRoot, createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const render = vi.hoisted(() => vi.fn());
vi.mock('./mermaid', () => ({ renderMermaid: render }));

import { createMermaidState, MERMAID_DEBOUNCE_MS } from './MermaidPreview';

describe('createMermaidState while a diagram is streamed in', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    render.mockReset();
    render.mockResolvedValue({ ok: true, url: 'data:x' });
  });
  afterEach(() => vi.useRealTimers());

  it('draws only the newest text and aborts the run for older text', async () => {
    await createRoot(async (dispose) => {
      const [source, setSource] = createSignal('graph TD\n A');
      const state = createMermaidState(source, () => true);
      await vi.advanceTimersByTimeAsync(0);
      expect(render).toHaveBeenCalledTimes(1);
      const firstSignal = render.mock.calls[0]?.[1] as AbortSignal;

      for (const text of ['graph TD\n A-->B', 'graph TD\n A-->B-->C']) {
        setSource(text);
        await vi.advanceTimersByTimeAsync(MERMAID_DEBOUNCE_MS - 50);
        expect(state().status).toBe('loading');
      }
      expect(firstSignal.aborted).toBe(true);
      expect(render).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(MERMAID_DEBOUNCE_MS);
      expect(render).toHaveBeenCalledTimes(2);
      expect(render.mock.calls[1]?.[0]).toBe('graph TD\n A-->B-->C');
      expect(state()).toEqual({ status: 'ready', url: 'data:x' });
      dispose();
    });
  });

  it('draws a text again that it came back to before the debounce ended', async () => {
    // A run that is aborted resolves as superseded, as the real renderer does.
    render.mockImplementation(
      (text: string, signal: AbortSignal) =>
        new Promise((resolve) => {
          signal.addEventListener('abort', () =>
            resolve({ ok: false, message: 'newer', superseded: true })
          );
          if (render.mock.calls.length > 1) {
            resolve({ ok: true, url: `data:${text}` });
          }
        })
    );
    await createRoot(async (dispose) => {
      const [source, setSource] = createSignal('graph TD\n A');
      const state = createMermaidState(source, () => true);
      await vi.advanceTimersByTimeAsync(0);
      expect(render).toHaveBeenCalledTimes(1);

      setSource('graph TD\n A-->B');
      await vi.advanceTimersByTimeAsync(100);
      setSource('graph TD\n A');
      await vi.advanceTimersByTimeAsync(100);
      expect(state().status).toBe('loading');

      await vi.advanceTimersByTimeAsync(MERMAID_DEBOUNCE_MS);
      expect(render).toHaveBeenCalledTimes(2);
      expect(render.mock.calls[1]?.[0]).toBe('graph TD\n A');
      expect(state()).toEqual({ status: 'ready', url: 'data:graph TD\n A' });
      dispose();
    });
  });

  it('never shows a superseded run as an error', async () => {
    render.mockResolvedValue({ ok: false, message: 'newer', superseded: true });
    await createRoot(async (dispose) => {
      const [source] = createSignal('graph TD\n A');
      const state = createMermaidState(source, () => true);
      await vi.advanceTimersByTimeAsync(0);
      expect(state().status).toBe('loading');
      dispose();
    });
  });

  it('shows an error that is not a superseded run', async () => {
    render.mockResolvedValue({ ok: false, message: 'Syntax error' });
    await createRoot(async (dispose) => {
      const [source] = createSignal('graph TD\n A');
      const state = createMermaidState(source, () => true);
      await vi.advanceTimersByTimeAsync(0);
      expect(state()).toEqual({ status: 'error', message: 'Syntax error' });
      dispose();
    });
  });
});
