import { describe, expect, it } from 'vitest';
import { formatDocumentName, formatDocumentTitle } from './filename';

describe('document names in the file list', () => {
  it.each([
    ['Report.v2', 'pdf', 'Report.v2.pdf'],
    ['Table', 'csv', 'Table.csv'],
    ['Brief', 'docx', 'Brief.docx'],
    ['Slides', 'pptx', 'Slides.pptx'],
    ['Recording', 'mp4', 'Recording.mp4'],
    ['Report.PDF', 'pdf', 'Report.PDF'],
    ['Notes', 'md', 'Notes'],
    ['Budget', 'spreadsheet', 'Budget'],
    ['Sketch', 'canvas', 'Sketch'],
    ['Design', 'fig', 'Design'],
    ['Mockup', 'psd', 'Mockup'],
  ])('displays %s with file type %s as %s', (name, fileType, expected) => {
    expect(formatDocumentTitle(name, fileType)).toBe(expected);
  });

  it('keeps the search entity name available for file operations', () => {
    expect(
      formatDocumentName('Report', 'pdf', { fullyQualifiedBlockName: true })
    ).toBe('Report');
  });
});
