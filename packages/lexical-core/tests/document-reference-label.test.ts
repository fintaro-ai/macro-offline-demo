import { createEditor } from 'lexical';
import { describe, expect, it } from 'vitest';
import { SupportedNodeTypes } from '../node-list';
import { $createDocumentCardNode } from '../nodes/DocumentCardNode';
import { $createDocumentMentionNode } from '../nodes/DocumentMentionNode';
import { E_DOCUMENT_CARD, E_DOCUMENT_MENTION } from '../transformers/mentions';
import { appOrigin } from '../utils/appOrigin';
import { markdownToPlainText, markdownToSearchText } from '../utils/parsers';

const reference = (tag: string, documentName?: string | null) =>
  `<${tag}>${JSON.stringify({ documentId: 'doc-1', blockName: 'md', documentName })}</${tag}>`;

describe('the label of a document reference', () => {
  it.each([
    ['', 'Linked item'],
    [' ', 'Linked item'],
    [null, 'Linked item'],
    [undefined, 'Linked item'],
    ['Plan', 'Plan'],
  ])('reads %j as %s in plain text', (name, label) => {
    for (const tag of ['m-document-mention', 'm-document-card']) {
      expect(markdownToPlainText(`See ${reference(tag, name)}`)).toBe(
        `See ${label}`
      );
    }
  });

  it('adds no words to a search query', () => {
    expect(
      markdownToSearchText(`budget ${reference('m-document-mention', '')}`)
    ).toBe('budget ');
  });

  it.each([
    ['', 'Linked item'],
    [' ', 'Linked item'],
    ['Plan', 'Plan'],
  ])('exports %j as a link named %s', (documentName, label) => {
    const editor = createEditor({ nodes: SupportedNodeTypes });
    const exported: (string | null | undefined)[] = [];
    editor.update(
      () => {
        const params = { documentId: 'doc-1', documentName, blockName: 'md' };
        exported.push(
          E_DOCUMENT_MENTION.export?.(
            $createDocumentMentionNode(params),
            () => ''
          ),
          E_DOCUMENT_CARD.export?.($createDocumentCardNode(params), () => '')
        );
      },
      { discrete: true }
    );
    const link = `[${label}](${appOrigin()}/app/md/doc-1)`;
    expect(exported).toEqual([link, link]);
  });
});
