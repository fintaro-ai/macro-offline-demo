import { $createListItemNode, $createListNode } from '@lexical/list';
import { $dfs } from '@lexical/utils';
import {
  $createClassedBlockNode,
  $createDocumentMentionNode,
  $createImageNode,
  $createVideoNode,
  $isDocumentMentionNode,
  $isImageNode,
  $isVideoNode,
} from '@macro-inc/lexical-core';
import { $createParagraphNode, $createTextNode, $getRoot } from 'lexical';
import { expect, it } from 'vitest';
import { createEmailEditor } from '../../email-compose/tests/editor';
import { createReplyEditor, replaceWrittenText } from './reply-editor';

it('rewrites prose twice without losing embedded attachments, media, or quoted content', () => {
  const editor = createEmailEditor('Original prose');
  editor.update(
    () => {
      $getRoot().append(
        $createParagraphNode().append(
          $createTextNode('An attachment: '),
          $createDocumentMentionNode({
            documentId: 'document',
            documentName: 'attachment.pdf',
            blockName: 'pdf',
          }),
          $createImageNode({
            srcType: 'url',
            url: 'cid:picture',
            alt: 'Inline picture',
          }),
          $createVideoNode({ srcType: 'url', url: 'https://example.com/video' })
        )
      );
      $getRoot().append(
        $createClassedBlockNode({
          tag: 'div',
          classes: ['macro_quote'],
        }).append(
          $createParagraphNode().append($createTextNode('Quoted thread'))
        )
      );
    },
    { discrete: true }
  );
  const embedded = () =>
    editor.getEditorState().read(() =>
      $dfs()
        .map(({ node }) => node)
        .filter(
          (node) =>
            $isDocumentMentionNode(node) ||
            $isImageNode(node) ||
            $isVideoNode(node)
        )
        .map((node) => node.exportJSON())
    );
  const original = embedded();
  expect(original).toHaveLength(3);
  for (const prose of ['First rewrite', 'Second rewrite']) {
    replaceWrittenText(editor, prose);
    expect(embedded()).toEqual(original);
    expect(
      editor.getEditorState().read(() => $getRoot().getTextContent())
    ).toContain(prose);
    expect(
      editor
        .getEditorState()
        .read(() => $getRoot().getLastChildOrThrow().getTextContent())
    ).toBe('Quoted thread');
  }
});

it('finds the editor of a mounted composer and follows whether it can be edited', () => {
  const root = document.createElement('div');
  const reply = createReplyEditor(root);
  expect(reply.text()).toBe('');
  expect(reply.disabled()).toBe(true);

  const editor = createEmailEditor('Hello');
  editor.setRootElement(root);
  expect(reply.text()).toBe('Hello');
  expect(reply.disabled()).toBe(false);
  editor.setEditable(false);
  expect(reply.disabled()).toBe(true);
});

it('keeps blank lines as paragraphs and a single newline as a line break', () => {
  const root = document.createElement('div');
  const editor = createEmailEditor('Hello');
  editor.setRootElement(root);
  const reply = createReplyEditor(root);
  reply.replace('Hello,\n\nIt works.\n\nKind regards\nThe team');
  expect(root.querySelectorAll('p')).toHaveLength(3);
  expect(root.querySelectorAll('br')).toHaveLength(1);
  expect(reply.text()).toBe('Hello,\n\nIt works.\n\nKind regards\nThe team');
});

it('reads a list with its numbers and leaves embedded items out of the words', () => {
  const root = document.createElement('div');
  const editor = createEmailEditor('Answers:');
  editor.setRootElement(root);
  editor.update(
    () => {
      $getRoot().append(
        $createListNode('number').append(
          $createListItemNode().append($createTextNode('Yes')),
          $createListItemNode().append($createTextNode('No'))
        ),
        $createParagraphNode().append(
          $createDocumentMentionNode({
            documentId: 'document',
            documentName: 'attachment.pdf',
            blockName: 'pdf',
          })
        )
      );
    },
    { discrete: true }
  );
  expect(createReplyEditor(root).text().trim()).toBe(
    'Answers:\n\n1. Yes\n2. No'
  );
});
