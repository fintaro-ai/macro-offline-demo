import { cleanup, render } from '@solidjs/testing-library';
import { afterEach, expect, it, vi } from 'vitest';
import { EntityTitle } from '../extractors/entity-title';
import type { DocumentEntity } from '../types/entity';
import type { SearchData, WithSearch } from '../types/search';

vi.mock(
  '@core/component/LexicalMarkdown/component/core/StaticMarkdown',
  () => ({
    StaticMarkdown: (props: { markdown: string }) => (
      <span>{props.markdown}</span>
    ),
  })
);
vi.mock('@core/component/LexicalMarkdown/theme', () => ({
  unifiedListMarkdownTheme: {},
}));

afterEach(cleanup);

it.each([
  ['local', 'Report', '<macro_em>Report</macro_em>.pdf'],
  ['service', 'Report', '<macro_em>Report</macro_em>.pdf'],
  ['service', 'Report.PDF', '<macro_em>Report.PDF</macro_em>'],
] satisfies [SearchData['source'], string, string][])(
  'displays the extension once in a %s search result for %s',
  (source, name, title) => {
    const entity: WithSearch<DocumentEntity> = {
      type: 'document',
      id: 'pdf',
      name,
      fileType: 'pdf',
      ownerId: 'owner',
      search: {
        source,
        nameHighlight: `<macro_em>${name}</macro_em>`,
        senderHighlightTerms: null,
        contentHitData: null,
      },
    };

    const { container } = render(() => <EntityTitle entity={entity} />);

    expect(container.textContent).toBe(title);
  }
);
