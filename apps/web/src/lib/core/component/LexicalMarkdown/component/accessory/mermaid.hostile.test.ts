import mermaid from 'mermaid';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setMermaidWorkerFactory } from '../../../../../workers/mermaid/client';
import { InProcessMermaidWorker } from '../../../../../workers/mermaid/in-process-worker';
import {
  EXTERNAL_DIAGRAMS,
  HOSTILE_DIAGRAMS,
  SEQUENCE_DIAGRAMS,
  UNSUPPORTED_TYPE_DIAGRAMS,
} from '../core/browser-test/mermaid-hostile';
import {
  findForbiddenMermaid,
  findForbiddenMermaidDiagram,
  findOverloadedMermaidDiagram,
  isMermaidTypeAllowed,
  renderMermaid,
} from './mermaid';

// The worker draws in this thread, with the real renderer and no DOM shim.
beforeEach(() => setMermaidWorkerFactory(() => new InProcessMermaidWorker()));
afterEach(() => setMermaidWorkerFactory(undefined));

// The browser test draws these and expects a picture, so each must parse: a
// diagram that fails to parse would only exercise the error path.
describe('hostile diagrams of the browser test', () => {
  it.each(Object.entries(HOSTILE_DIAGRAMS))(
    '%s parses as a drawn type',
    async (_id, lines) => {
      const { diagramType } = await mermaid.parse(lines.join('\n'));
      expect(isMermaidTypeAllowed(diagramType)).toBe(true);
    }
  );

  it.each(Object.entries(HOSTILE_DIAGRAMS))(
    '%s is not refused up front',
    (_id, lines) => {
      expect(findForbiddenMermaid(lines.join('\n'))).toBeUndefined();
    }
  );

  it.each(Object.entries(EXTERNAL_DIAGRAMS))(
    '%s is refused up front',
    (_id, lines) => {
      expect(findForbiddenMermaid(lines.join('\n'))).toBeDefined();
    }
  );

  // The spellings that got past an `img:` pattern really parse, so the
  // refusal has to come from the `@{` check, not from a parse error.
  it.each(
    Object.entries(EXTERNAL_DIAGRAMS).filter(([id]) =>
      id.startsWith('external-image')
    )
  )(
    '%s parses and is refused as a whole by the renderer entry point',
    async (_id, lines) => {
      const source = lines.join('\n');
      await expect(mermaid.parse(source)).resolves.toBeTruthy();
      const result = await renderMermaid(source);
      expect(result).toEqual({
        ok: false,
        message: expect.stringMatching(/not supported/),
      });
    }
  );

  // The second layer: whatever got past the text filters, a node of the parsed
  // diagram that carries an image or icon is refused. The diagram is built
  // straight from the renderer, with no text filter in front of it.
  it.each(
    Object.entries(EXTERNAL_DIAGRAMS).filter(([id]) =>
      id.startsWith('external-image-directive')
    )
  )('%s is refused from the parsed nodes alone', async (_id, lines) => {
    const diagram = await mermaid.mermaidAPI.getDiagramFromText(
      lines.join('\n')
    );
    expect(diagram.type).toBe('flowchart-v2');
    expect(findForbiddenMermaidDiagram(diagram)).toMatch(/not supported/);
  });

  it.each(Object.entries(HOSTILE_DIAGRAMS))(
    '%s has no image or icon node',
    async (_id, lines) => {
      const diagram = await mermaid.mermaidAPI.getDiagramFromText(
        lines.join('\n')
      );
      expect(findForbiddenMermaidDiagram(diagram)).toBeUndefined();
    }
  );

  // A sequence diagram is allowed: it names a URL (an icon, a detail) but the
  // text and node checks do not refuse it, and the renderer reports `sequence`.
  it.each(Object.entries(SEQUENCE_DIAGRAMS))(
    '%s parses as a sequence diagram and passes every check',
    async (_id, lines) => {
      const source = lines.join('\n');
      expect(findForbiddenMermaid(source)).toBeUndefined();
      const diagram = await mermaid.mermaidAPI.getDiagramFromText(source);
      expect(diagram.type).toBe('sequence');
      expect(isMermaidTypeAllowed(diagram.type)).toBe(true);
      expect(findForbiddenMermaidDiagram(diagram)).toBeUndefined();
      expect(findOverloadedMermaidDiagram(diagram)).toBeUndefined();
    }
  );

  it.each(Object.entries(UNSUPPORTED_TYPE_DIAGRAMS))(
    '%s parses and is refused by its type',
    async (_id, lines) => {
      const source = lines.join('\n');
      const { diagramType } = await mermaid.parse(source);
      expect(isMermaidTypeAllowed(diagramType)).toBe(false);
      const result = await renderMermaid(source);
      expect(result).toEqual({
        ok: false,
        message: expect.stringMatching(/not supported/),
      });
    }
  );
});
