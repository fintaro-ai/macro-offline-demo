import { describe, expect, it } from 'vitest';
import { originalMacroKit } from '../engine/original';
import type { BrandKit } from '../engine/types';
import { ensureKitFontFaces } from './font-faces';
import { getBundledFont, libraryFontsRegistered } from './index';

const LIBRARY_STYLE = 'branding-studio-library-fonts';

function kitWithHeading(id: string, family: string): BrandKit {
  const kit = originalMacroKit();
  return {
    ...kit,
    typography: {
      ...kit.typography,
      heading: { family, source: 'bundled', fileIds: [id] },
    },
  };
}

describe('ensureKitFontFaces', () => {
  it('leaves the font library unloaded for a kit of core faces', () => {
    ensureKitFontFaces(document, originalMacroKit());
    expect(document.getElementById('branding-studio-fonts')).toBeTruthy();
    expect(document.getElementById(LIBRARY_STYLE)).toBeNull();
    expect(libraryFontsRegistered()).toBe(false);
    expect(getBundledFont('eb-garamond')).toBeUndefined();
  });

  it('loads the library for a kit that names one of its families', async () => {
    ensureKitFontFaces(document, kitWithHeading('eb-garamond', 'EB Garamond'));
    await expect
      // The library is a lazy chunk; a loaded full suite needs more than the default 1s.
      .poll(() => document.getElementById(LIBRARY_STYLE)?.textContent ?? '', {
        timeout: 15_000,
      })
      .toContain('font-family: "EB Garamond"');
    expect(getBundledFont('eb-garamond')?.tier).toBe('library');
  });
});
