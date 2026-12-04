import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import type { BrandKit } from '../../engine/types';
import { loadPreset } from '../../presets';
import { brandedDocx, brandedXlsx } from './office';
import { brandGuide, TEMPLATE_IDS, templateDocument } from './templates';
import {
  ARTBOARD,
  alignLayer,
  croppedSvg,
  drawingSvg,
  type Layer,
  layerBox,
  moveLayer,
} from './vector';

async function presetKit(): Promise<BrandKit> {
  const kit = await loadPreset('kira-editorial');
  if (!kit) throw new Error('The bundled preset Kira A is missing.');
  return kit;
}

const KIT = await presetKit();

const RECT: Layer = {
  id: 'rect-1',
  kind: 'rect',
  n: 1,
  x: 10,
  y: 20,
  width: 100,
  height: 60,
  fill: '#1f4a5c',
  stroke: 'none',
  strokeWidth: 0,
};

function unzipText(bytes: Uint8Array): Record<string, string> {
  return Object.fromEntries(
    Object.entries(unzipSync(bytes)).map(([path, data]) => [
      path,
      strFromU8(data),
    ])
  );
}

describe('vector document', () => {
  it('aligns a layer to the artboard on each edge and center', () => {
    expect(alignLayer(RECT, 'center').x).toBe((ARTBOARD - 100) / 2);
    expect(alignLayer(RECT, 'right').x).toBe(ARTBOARD - 100);
    expect(alignLayer(RECT, 'left').x).toBe(0);
    expect(alignLayer(RECT, 'middle').y).toBe((ARTBOARD - 60) / 2);
    expect(alignLayer(RECT, 'bottom').y).toBe(ARTBOARD - 60);
    expect(alignLayer(RECT, 'top').y).toBe(0);
  });

  it('moves a path with its points', () => {
    const path: Layer = {
      ...RECT,
      kind: 'path',
      points: [
        [0, 0],
        [40, 30],
      ],
    };
    const moved = moveLayer(path, 5, 7);
    expect(moved.points).toEqual([
      [5, 7],
      [45, 37],
    ]);
    expect(layerBox(moved)).toEqual({ x: 5, y: 7, width: 40, height: 30 });
  });

  it('escapes text and crops the view box around the layers', () => {
    const text: Layer = {
      ...RECT,
      id: 'text-1',
      kind: 'text',
      text: 'A<B & "C"',
      fontSize: 40,
      fill: '#000000',
    };
    const svg = drawingSvg([RECT, text]);
    expect(svg).toContain(`viewBox="0 0 ${ARTBOARD} ${ARTBOARD}"`);
    expect(svg).toContain('A&#60;B &#38; &#34;C&#34;');
    expect(svg).not.toContain('A<B');

    // The rect spans 10..110 × 20..80; 8px margin on every side.
    expect(croppedSvg([RECT])).toContain('viewBox="2 12 116 76"');
  });
});

describe('Office files', () => {
  it('writes a DOCX whose styles carry the kit fonts and primary color', async () => {
    const files = unzipText(
      await brandedDocx(KIT, {
        title: 'Brief <Entwurf>',
        markdown: '## Betreff\n\n**Hallo** Welt\n\n---\n\n> Gruß',
      })
    );
    expect(Object.keys(files)).toEqual(
      expect.arrayContaining([
        '[Content_Types].xml',
        '_rels/.rels',
        'word/document.xml',
        'word/styles.xml',
      ])
    );
    const primary = KIT.themes.light.primary.slice(1).toUpperCase();
    expect(files['word/styles.xml']).toContain(`w:val="${primary}"`);
    expect(files['word/styles.xml']).toContain(KIT.typography.heading.family);
    const document = files['word/document.xml'];
    expect(document).toContain('Brief &#60;Entwurf&#62;');
    expect(document).toContain('<w:pStyle w:val="Heading1"/>');
    expect(document).toContain('>Hallo Welt<');
    expect(document).toContain('>Gruß<');
    expect(document).not.toContain('**');
  });

  it('writes an XLSX with a branded header row and formulas', async () => {
    const files = unzipText(
      await brandedXlsx(
        KIT,
        'Angebot mit einem sehr langen Blattnamen über 31 Zeichen',
        ['Position', 'Betrag'],
        [
          ['Lizenz', 1200],
          ['Summe', { formula: 'SUM(B2:B2)' }],
        ]
      )
    );
    const primary = KIT.themes.light.primary.slice(1).toUpperCase();
    expect(files['xl/styles.xml']).toContain(`rgb="FF${primary}"`);
    // Excel's sheet names hold at most 31 characters.
    expect(files['xl/workbook.xml']).toContain(
      'name="Angebot mit einem sehr langen B"'
    );
    const sheet = files['xl/worksheets/sheet1.xml'];
    expect(sheet).toContain('<c r="A1" t="inlineStr" s="1">');
    expect(sheet).toContain('<c r="B2" s="2"><v>1200</v></c>');
    expect(sheet).toContain('<f>SUM(B2:B2)</f>');
  });
});

describe('templates', () => {
  it('writes a brand guide with the palette and type of the kit', () => {
    const guide = brandGuide(KIT);
    expect(guide.title).toContain(KIT.appName);
    expect(guide.markdown).toContain(KIT.themes.light.primary);
    expect(guide.markdown).toContain(KIT.typography.heading.family);
  });

  it('fills every template with the kit name', () => {
    for (const id of TEMPLATE_IDS) {
      const document = templateDocument(KIT, id);
      expect(document.title, id).not.toBe('');
      expect(document.markdown, id).toContain(KIT.appName);
    }
  });
});
