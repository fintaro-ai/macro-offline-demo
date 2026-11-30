/**
 * @file Draws the text of a `mermaid` code block as a picture.
 *
 * The renderer is a large dependency and its layout can take arbitrarily long
 * on a hostile diagram, so it never runs on the main thread: it runs in a
 * dedicated worker (`src/lib/workers/mermaid`) that is ended after
 * `MERMAID_RENDER_TIMEOUT_MS`. The main thread checks the text first
 * (`findForbiddenMermaid`), the worker checks the parsed diagram and draws, and
 * the SVG that comes back is size-capped here before anything reads it. Its
 * output is never mounted into the page: callers show the SVG as
 * `<img src="data:image/svg+xml…">`, which runs no script and loads no external
 * resource, the same way the SVG preview does. The checks themselves live in
 * `mermaid-checks.ts` and are re-exported here.
 */
import { Telemetry } from '@macro-inc/observability';
import {
  MERMAID_RENDER_TIMEOUT_MS,
  runMermaidWorker,
} from '../../../../../workers/mermaid/client';
import { findForbiddenMermaid, mermaidDiagramType } from './mermaid-checks';

export * from './mermaid-checks';

/** A drawn diagram whose SVG is longer than this many characters is dropped. */
export const MERMAID_MAX_SVG_LENGTH = 2_000_000;

export type MermaidResult =
  | { ok: true; url: string }
  | { ok: false; message: string; superseded?: true };

export const TIMED_OUT_MESSAGE = 'This diagram took too long to draw.';
export const SVG_TOO_LARGE_MESSAGE = 'This diagram is too large to show.';
const CRASHED_MESSAGE = 'The diagram renderer stopped unexpectedly.';
export const SUPERSEDED_MESSAGE =
  'A newer version of the diagram is being drawn.';

let queue: Promise<unknown> = Promise.resolve();

/**
 * Runs diagram work one at a time: the worker draws one diagram, and a diagram
 * waits here until the one before it is drawn or ended.
 */
function serialize<T>(task: () => Promise<T>): Promise<T> {
  const previous = queue;
  const run = (async () => {
    await previous;
    return task();
  })();
  queue = (async () => {
    try {
      await run;
    } catch {
      // The caller sees the failure; the chain only waits for the end.
    }
  })();
  return run;
}

/**
 * Draws a diagram, or says why it cannot. Never throws for a bad diagram.
 * `signal` aborts a run that a newer text has replaced: one still waiting in
 * the queue never starts, and one that is drawing has its worker ended. Both
 * answer with a `superseded` result, which callers never show as an error.
 */
export function renderMermaid(
  source: string,
  signal?: AbortSignal
): Promise<MermaidResult> {
  return Telemetry.span('markdown.mermaid_render', async (span) => {
    span.setAttr('mermaid.source_length', source.length);
    const superseded = () => {
      span.setAttr('mermaid.superseded', true);
      return {
        ok: false,
        message: SUPERSEDED_MESSAGE,
        superseded: true,
      } satisfies MermaidResult;
    };
    const failed = (message: string) => {
      span.setAttr('mermaid.error', true);
      return { ok: false, message } satisfies MermaidResult;
    };
    const forbidden = findForbiddenMermaid(source);
    if (forbidden) return failed(forbidden);
    span.setAttr('mermaid.diagram_type', mermaidDiagramType(source));
    return serialize(async () => {
      if (signal?.aborted) return superseded();
      const outcome = await runMermaidWorker(
        source,
        signal,
        MERMAID_RENDER_TIMEOUT_MS
      );
      switch (outcome.kind) {
        case 'aborted':
          return superseded();
        case 'timeout':
          span.setAttr('mermaid.timed_out', true);
          return failed(TIMED_OUT_MESSAGE);
        case 'crashed':
          span.setAttr('mermaid.worker_crashed', true);
          return failed(CRASHED_MESSAGE);
        case 'done':
          break;
      }
      span.setAttr('mermaid.worker_ms', outcome.workerMs);
      const { result } = outcome;
      if (!result.ok) {
        // The reason is a fixed word, never the diagram's text.
        span.setAttr(`mermaid.${result.reason}`, true);
        return failed(result.message);
      }
      // The cap comes first: nothing else reads an SVG that is too long.
      span.setAttr('mermaid.svg_length', result.svg.length);
      if (result.svg.length > MERMAID_MAX_SVG_LENGTH) {
        span.setAttr('mermaid.svg_too_large', true);
        return failed(SVG_TOO_LARGE_MESSAGE);
      }
      span.setAttr('mermaid.error', false);
      return {
        ok: true,
        url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(result.svg)}`,
      } satisfies MermaidResult;
    });
  });
}
