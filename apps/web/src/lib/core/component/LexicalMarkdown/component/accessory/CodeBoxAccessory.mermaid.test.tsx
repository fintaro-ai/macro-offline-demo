import { $isCodeNode } from '@lexical/code';
import {
  $createCustomCodeNode,
  $isCustomCodeNode,
  NodeReplacements,
  SupportedNodeTypes,
} from '@macro-inc/lexical-core';
import { render, screen, waitFor } from '@solidjs/testing-library';
import {
  $createTextNode,
  $getNodeByKey,
  $getRoot,
  createEditor,
  type LexicalEditor,
} from 'lexical';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const draw = vi.hoisted(() => vi.fn());
vi.mock('./mermaid', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./mermaid')>()),
  renderMermaid: draw,
}));
vi.mock('@core/constant/featureFlags', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@core/constant/featureFlags')>()),
  ENABLE_MERMAID_PREVIEW: true,
}));
vi.mock('@core/block', () => ({
  isInBlock: () => false,
  useIsNestedBlock: () => false,
}));
vi.mock('../../directive/glueToElement', () => ({ glueToElement: () => {} }));

import { CodeBoxAccessory } from './CodeBoxAccessory';

function makeEditor(previewEnabled: boolean, code = 'graph TD\n  A-->B') {
  const root = document.createElement('div');
  root.contentEditable = 'true';
  document.body.append(root);
  const editor = createEditor({
    nodes: [...SupportedNodeTypes, ...NodeReplacements],
    onError: (error) => {
      throw error;
    },
  });
  editor.setRootElement(root);
  let key = '';
  editor.update(
    () => {
      const node = $createCustomCodeNode('mermaid');
      node.append($createTextNode(code));
      node.setPreviewEnabled(previewEnabled);
      $getRoot().clear().append(node);
      key = node.getKey();
    },
    { discrete: true }
  );
  const box = editor.getElementByKey(key) as HTMLElement;
  return { editor, key, box };
}

function savedPreview(editor: LexicalEditor, key: string) {
  return editor.read(() => {
    const node = $getNodeByKey(key);
    return $isCustomCodeNode(node) ? node.getPreviewEnabled() : undefined;
  });
}

describe('a mermaid code box in a document', () => {
  beforeEach(() => draw.mockReset());
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('shows the diagram of a document that was saved with the preview on', async () => {
    draw.mockResolvedValue({ ok: true, url: 'data:image/svg+xml,x' });
    const { editor, key, box } = makeEditor(true);
    render(() => (
      <CodeBoxAccessory floatRef={box} editor={editor} nodeKey={key} />
    ));
    const toggle = await screen.findByRole('switch', { name: 'Preview' });
    await waitFor(() =>
      expect(toggle.getAttribute('aria-checked')).toBe('true')
    );
    await waitFor(() =>
      expect(
        document.querySelector('img[alt="Mermaid diagram"]')
      ).not.toBeNull()
    );
  });

  it('saves the preview switch with the document', async () => {
    draw.mockResolvedValue({ ok: true, url: 'data:image/svg+xml,x' });
    const { editor, key, box } = makeEditor(false);
    render(() => (
      <CodeBoxAccessory floatRef={box} editor={editor} nodeKey={key} />
    ));
    const toggle = await screen.findByRole('switch', { name: 'Preview' });
    toggle.click();
    await waitFor(() => expect(savedPreview(editor, key)).toBe(true));
    toggle.click();
    await waitFor(() => expect(savedPreview(editor, key)).toBe(false));
  });

  it('shows a syntax error in full beside the code, which stays editable', async () => {
    const message =
      'Parse error on line 2: Expecting SEMI, NEWLINE, EOF, got NODE_STRING in a diagram that is long';
    draw.mockResolvedValue({ ok: false, message });
    const { editor, key, box } = makeEditor(true, 'graph TD\n  A--');
    render(() => (
      <CodeBoxAccessory floatRef={box} editor={editor} nodeKey={key} />
    ));
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toBe(message);
    expect(alert.className).not.toContain('truncate');
    expect(alert.querySelector('*')).toBeNull();
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(box.classList.contains('preview-mode')).toBe(false);
    expect(box.contentEditable).not.toBe('false');
  });

  it('draws the code again after it is edited, and clears the error', async () => {
    draw.mockImplementation(async (text: string) =>
      String(text).endsWith('A--')
        ? { ok: false, message: 'Syntax error' }
        : { ok: true, url: 'data:image/svg+xml,fixed' }
    );
    const { editor, key, box } = makeEditor(true, 'graph TD\n  A--');
    render(() => (
      <CodeBoxAccessory floatRef={box} editor={editor} nodeKey={key} />
    ));
    await screen.findByRole('alert');

    editor.update(
      () => {
        const node = $getRoot().getFirstChild();
        if ($isCodeNode(node)) {
          node.clear().append($createTextNode('graph TD\n  A-->B'));
        }
      },
      { discrete: true }
    );
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    await waitFor(() =>
      expect(draw).toHaveBeenLastCalledWith(
        'graph TD\n  A-->B',
        expect.anything()
      )
    );
    await waitFor(() =>
      expect(
        document.querySelector('img[alt="Mermaid diagram"]')
      ).not.toBeNull()
    );
  });
});
