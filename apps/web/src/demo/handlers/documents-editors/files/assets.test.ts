import { describe, expect, it } from 'vitest';
import { shippedType } from './assets';

describe('shippedType', () => {
  it('names the media type from the source file, not the served URL', () => {
    // A built page inlines a small SVG as a data: URL with no extension.
    expect(shippedType('../../../assets/documents-editors/logo-2027.svg')).toBe(
      'image/svg+xml'
    );
    expect(
      shippedType('../../../assets/documents-editors/budget.de.xlsx')
    ).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(shippedType('../../../assets/documents-editors/x.bin')).toBe(
      'application/octet-stream'
    );
  });
});
