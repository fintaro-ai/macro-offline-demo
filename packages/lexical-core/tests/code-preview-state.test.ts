import { createHeadlessEditor } from '@lexical/headless';
import { $getRoot } from 'lexical';
import { describe, expect, it } from 'vitest';
import { NodeReplacements, SupportedNodeTypes } from '../node-list';
import {
  $createCustomCodeNode,
  $isCustomCodeNode,
} from '../nodes/CustomCodeNode';

function makeEditor() {
  return createHeadlessEditor({
    nodes: [...SupportedNodeTypes, ...NodeReplacements],
  });
}

function build(language: string, enabled: boolean) {
  const editor = makeEditor();
  editor.update(
    () => {
      const node = $createCustomCodeNode(language);
      node.setPreviewEnabled(enabled);
      $getRoot().clear().append(node);
    },
    { discrete: true }
  );
  return editor;
}

function previewOf(editor: ReturnType<typeof makeEditor>) {
  return editor.read(() => {
    const node = $getRoot().getFirstChild();
    return $isCustomCodeNode(node) ? node.getPreviewEnabled() : undefined;
  });
}

describe('a code block keeps its preview state in the document', () => {
  it('saves and loads previewEnabled for a mermaid block', () => {
    const json = JSON.stringify(build('mermaid', true).getEditorState());
    expect(json).toContain('"previewEnabled":true');

    const loaded = makeEditor();
    loaded.setEditorState(loaded.parseEditorState(json), {
      tag: 'history-merge',
    });
    expect(previewOf(loaded)).toBe(true);
  });

  it('keeps previewEnabled when a block is set to mermaid', () => {
    const editor = build('svg', true);
    editor.update(
      () => {
        const node = $getRoot().getFirstChild();
        if ($isCustomCodeNode(node)) node.setLanguage('mermaid');
      },
      { discrete: true }
    );
    expect(previewOf(editor)).toBe(true);
  });

  it('turns previewEnabled off when a block is set to a language without preview', () => {
    const editor = build('mermaid', true);
    editor.update(
      () => {
        const node = $getRoot().getFirstChild();
        if ($isCustomCodeNode(node)) node.setLanguage('javascript');
      },
      { discrete: true }
    );
    expect(previewOf(editor)).toBe(false);
  });
});
