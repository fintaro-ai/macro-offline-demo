/**
 * @file Checks and draws one diagram with the renderer. Runs inside the render
 * worker (and in tests, in the same thread), never on the main thread: the
 * renderer's layout can take arbitrarily long on a hostile diagram, and only
 * a worker that can be terminated bounds that.
 *
 * Every check the main thread's `findForbiddenMermaid` cannot make from the
 * text happens here, on the one parse of the diagram: its detected type, its
 * nodes and its size, all before anything is drawn.
 */
import {
  findForbiddenMermaidDiagram,
  findOverloadedMermaidDiagram,
  isMermaidTypeAllowed,
  MERMAID_CONFIG,
  mermaidErrorMessage,
  UNSUPPORTED_TYPE_MESSAGE,
} from '@core/component/LexicalMarkdown/component/accessory/mermaid-checks';
import type { MermaidDrawResult } from './protocol';
import { sanitizeMermaidSvg } from './sanitize';

type MermaidApi = typeof import('mermaid')['default'];

const UNREADABLE_SVG_MESSAGE = 'The diagram could not be drawn.';
export const LOAD_FAILED_MESSAGE = 'The diagram renderer could not be loaded.';

let mermaidApi: Promise<MermaidApi> | undefined;

/** Imports the renderer once and configures it. A failed load can be retried. */
export function loadMermaid(): Promise<MermaidApi> {
  mermaidApi ??= importMermaid();
  return mermaidApi;
}

async function importMermaid(): Promise<MermaidApi> {
  try {
    const { default: mermaid } = await import('mermaid');
    mermaid.initialize(MERMAID_CONFIG);
    return mermaid;
  } catch (error) {
    mermaidApi = undefined;
    throw error;
  }
}

let renderCount = 0;

/** Draws a diagram, or says why it cannot. Never throws for a bad diagram. */
export async function drawMermaid(source: string): Promise<MermaidDrawResult> {
  let mermaid: MermaidApi;
  try {
    mermaid = await loadMermaid();
  } catch {
    return { ok: false, message: LOAD_FAILED_MESSAGE, reason: 'load_failed' };
  }
  try {
    // One parse: the diagram the renderer will draw, read after it removed
    // directives. Type, nodes and links are checked on this result;
    // `render` parses again inside the renderer.
    const diagram = await mermaid.mermaidAPI.getDiagramFromText(source);
    const type = (diagram as { type?: unknown } | undefined)?.type;
    if (typeof type !== 'string' || !isMermaidTypeAllowed(type)) {
      return {
        ok: false,
        message: UNSUPPORTED_TYPE_MESSAGE,
        reason: 'unsupported_type',
      };
    }
    const forbiddenNode = findForbiddenMermaidDiagram(diagram);
    if (forbiddenNode) {
      return { ok: false, message: forbiddenNode, reason: 'forbidden_node' };
    }
    const overloaded = findOverloadedMermaidDiagram(diagram);
    if (overloaded) {
      return { ok: false, message: overloaded, reason: 'too_complex' };
    }
  } catch (error) {
    return { ok: false, message: mermaidErrorMessage(error), reason: 'error' };
  }
  const id = `macro-mermaid-${++renderCount}`;
  try {
    const { svg } = await mermaid.render(id, source);
    // Whatever the diagram made the renderer write, the picture that leaves
    // the worker names no resource and carries no handler.
    const clean = sanitizeMermaidSvg(svg);
    if (!clean.ok) {
      return {
        ok: false,
        message: UNREADABLE_SVG_MESSAGE,
        reason: 'error',
      };
    }
    return { ok: true, svg: clean.svg };
  } catch (error) {
    return { ok: false, message: mermaidErrorMessage(error), reason: 'error' };
  } finally {
    // The renderer measures text in a scratch element it normally removes.
    document.getElementById(id)?.remove();
    document.getElementById(`d${id}`)?.remove();
  }
}
