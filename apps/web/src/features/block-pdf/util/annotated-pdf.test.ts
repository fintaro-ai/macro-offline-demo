import { APP_NAME } from '@core/constant/appName';
import {
  concatTransformationMatrix,
  decodePDFRawStream,
  degrees,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFString,
} from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import type { IHighlight } from '../model/Highlight';
import type { ThreadPayload } from '../type/comments';
import { ShapeType } from '../type/pdfJs';
import type { IPlaceable } from '../type/placeables';
import { buildAnnotatedPdf, displayToPdf } from './annotated-pdf';

const PNG_1PX =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

async function blankPdf(pages = 1, rotation = 0) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([600, 800]);
    page.setRotation(degrees(rotation));
  }
  return doc.save();
}

/** The decoded content streams of a page, as text. */
async function pageContent(bytes: Uint8Array, pageIndex: number) {
  const doc = await PDFDocument.load(bytes);
  const contents = doc.getPage(pageIndex).node.Contents();
  const refs =
    contents instanceof PDFArray
      ? contents.asArray()
      : contents
        ? [contents]
        : [];
  return refs
    .map((ref) => {
      const stream =
        ref instanceof PDFRef ? doc.context.lookup(ref) : (ref as unknown);
      if (!(stream instanceof PDFRawStream)) return '';
      return new TextDecoder('latin1').decode(
        decodePDFRawStream(stream).decode()
      );
    })
    .join('\n');
}

async function pageAnnots(bytes: Uint8Array, pageIndex: number) {
  const doc = await PDFDocument.load(bytes);
  const annots = doc.getPage(pageIndex).node.Annots()?.asArray() ?? [];
  return annots.map((ref) => {
    const dict = doc.context.lookup(ref, PDFDict);
    const contents = dict.get(PDFName.of('Contents'));
    const text =
      contents instanceof PDFHexString || contents instanceof PDFString
        ? contents.decodeText()
        : '';
    return {
      subtype: dict.get(PDFName.of('Subtype'))?.toString(),
      text,
    };
  });
}

/** A PDF whose first page holds annotations of these subtypes, in order. */
async function pdfWithAnnotations(
  annots: { subtype: string; contents: string; flags?: number }[]
) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([600, 800]);
  for (const { subtype, contents, flags } of annots) {
    // Flags as an indirect object, which readers resolve like a number.
    const dict = doc.context.obj({
      Type: 'Annot',
      Subtype: subtype,
      Rect: [10, 10, 100, 40],
      Contents: PDFString.of(contents),
      ...(flags === undefined
        ? {}
        : { F: doc.context.register(doc.context.obj(flags)) }),
    });
    page.node.addAnnot(doc.context.register(dict));
  }
  return doc.save();
}

async function annotContents(bytes: Uint8Array) {
  return (await pageAnnots(bytes, 0)).map((a) => a.text);
}

const hex = (text: string) =>
  Array.from(text, (c) => c.charCodeAt(0).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();

const highlight = (over: Partial<IHighlight> = {}): IHighlight => ({
  pageNum: 0,
  rects: [{ top: 0.1, left: 0.1, width: 0.5, height: 0.02 }],
  color: { red: 253, green: 224, blue: 71, alpha: 0.4 },
  type: 1,
  thread: null,
  text: 'marked',
  uuid: 'h1',
  hasTempThread: false,
  existsOnServer: true,
  ...over,
});

const base = {
  allowableEdits: 'locked' as const,
  wasEdited: true,
  wasDeleted: false,
  pageRange: new Set([0]),
  position: {
    xPct: 0.1,
    yPct: 0.5,
    widthPct: 0.4,
    heightPct: 0.1,
    rotation: 0,
  },
  shouldLockOnSave: false,
  originalPage: 0,
  originalIndex: -1,
  internalId: 'p1',
};

const textBox = (text: string, over: Partial<typeof base> = {}): IPlaceable =>
  ({
    ...base,
    ...over,
    payloadType: 'free-text-annotation',
    payload: {
      color: { red: 0, green: 0, blue: 0 },
      fontSize: 12,
      fontFamily: 'Times New Roman',
      bold: false,
      italic: false,
      underlined: false,
      text,
      textType: 'annotation',
    },
  }) as IPlaceable;

const thread = (over: Partial<ThreadPayload> = {}): ThreadPayload =>
  ({
    threadId: 't1',
    rootId: 'm1',
    anchorId: 'a1',
    page: 0,
    isResolved: false,
    comments: [
      { content: 'Bitte prüfen', sender: { id: 'u', type: 'user' } },
      { content: 'Erledigt', sender: { id: 'u', type: 'user' } },
    ],
    ...over,
  }) as unknown as ThreadPayload;

describe('displayToPdf', () => {
  const box = { x: 0, y: 0, width: 600, height: 800 };
  it.each([
    [0, { x: 60, y: 720 }],
    [90, { x: 60, y: 80 }],
    [180, { x: 540, y: 80 }],
    [270, { x: 540, y: 720 }],
  ])('maps the viewer top left on a page rotated %i°', (rotation, point) => {
    expect(displayToPdf(box, rotation, 0.1, 0.1)).toEqual(point);
  });

  it('honours a crop box offset', () => {
    expect(
      displayToPdf({ x: 10, y: 20, width: 600, height: 800 }, 0, 0, 0)
    ).toEqual({ x: 10, y: 820 });
  });
});

describe('buildAnnotatedPdf', () => {
  it('returns the original bytes when there is nothing to add', async () => {
    const bytes = await blankPdf();

    const out = await buildAnnotatedPdf({
      bytes,
      highlights: [],
      placeables: [],
      threads: [],
    });

    expect(out).toEqual({ bytes, skipped: 0 });
    expect(out.bytes).toBe(bytes);
  });

  it('draws highlights on their page only', async () => {
    const bytes = await blankPdf(2);

    const { bytes: out } = await buildAnnotatedPdf({
      bytes,
      highlights: [highlight({ pageNum: 1 })],
      placeables: [],
      threads: [],
    });

    expect(await pageContent(out, 0)).not.toContain(' cm');
    // Bottom left at 0.1 × 600 = 60, 800 − (0.1 + 0.02) × 800 = 704; 300 × 16.
    const content = await pageContent(out, 1);
    expect(content).toContain('1 0 0 1 60 704 cm');
    expect(content).toContain('300 16 l');
  });

  it('writes text boxes with their text', async () => {
    const { bytes: out } = await buildAnnotatedPdf({
      bytes: await blankPdf(),
      highlights: [],
      placeables: [textBox('Hallo Welt')],
      threads: [],
    });

    expect(await pageContent(out, 0)).toContain(`<${hex('Hallo')}`);
  });

  it('keeps every line of a text box taller than its saved box', async () => {
    // The viewer draws the box larger than its saved size at most zoom levels,
    // so text that wraps past the saved height is still on screen there.
    const { bytes: out } = await buildAnnotatedPdf({
      bytes: await blankPdf(),
      highlights: [],
      placeables: [
        textBox('Signiert Erste Zweite Dritte', {
          position: { ...base.position, widthPct: 0.1, heightPct: 0.02 },
        }),
      ],
      threads: [],
    });

    const content = await pageContent(out, 0);
    for (const word of ['Signiert', 'Erste', 'Zweite', 'Dritte']) {
      expect(content).toContain(hex(word));
    }
  });

  it('keeps German characters and drops characters the font lacks', async () => {
    const { bytes: out } = await buildAnnotatedPdf({
      bytes: await blankPdf(),
      highlights: [],
      placeables: [textBox('Größe 5 € ✓')],
      threads: [],
    });

    // WinAnsi: ö = F6, ß = DF, € = 80; ✓ is not in the font and becomes ?.
    expect(await pageContent(out, 0)).toContain('<4772F6DF6520352080203F>');
  });

  it('skips deleted placeables', async () => {
    const { bytes: out } = await buildAnnotatedPdf({
      bytes: await blankPdf(),
      highlights: [],
      placeables: [textBox('Weg', { wasDeleted: true })],
      threads: [],
    });

    expect(await pageContent(out, 0)).not.toContain(hex('Weg'));
  });

  it('places a signature image', async () => {
    const { bytes: out } = await buildAnnotatedPdf({
      bytes: await blankPdf(),
      highlights: [],
      placeables: [
        {
          ...base,
          payloadType: 'signature',
          payload: {
            base64: PNG_1PX,
            opacity: 1,
            aspectRatio: 4,
            dateTime: 0,
            location: '',
            email: '',
            signerCert: null,
            signatureType: 'image',
          },
        } as IPlaceable,
      ],
      threads: [],
    });

    expect(await pageContent(out, 0)).toMatch(/\/Image-\d+ Do/);
  });

  it.each([
    // A 240 × 80 box: an ellipse of four curves, a triangle under its apex,
    // and a black redaction rectangle.
    [ShapeType.CIRCLE, false, /-120 0 m\n(.* c\n){4}/],
    [ShapeType.TRIANGLE, false, /120 0 m\n240 80 l\n0 80 l\n/],
    [ShapeType.RECTANGLE, true, /^0 0 0 rg$/m],
  ])('draws a %s shape (redact %s)', async (shape, redact, operator) => {
    const color = { red: 200, green: 30, blue: 30, alpha: 1 };
    const { bytes: out } = await buildAnnotatedPdf({
      bytes: await blankPdf(),
      highlights: [],
      placeables: [
        {
          ...base,
          payloadType: 'shape',
          payload: {
            shape,
            redact,
            fillColor: color,
            borderColor: color,
            borderWidth: 1,
            color,
          },
        } as IPlaceable,
      ],
      threads: [],
    });

    expect(await pageContent(out, 0)).toMatch(operator);
  });

  describe('annotations the PDF already holds', () => {
    const imported = (over: Partial<typeof base> = {}) =>
      ({
        ...textBox('Neu'),
        ...over,
        wasEdited: over.wasEdited ?? false,
        originalIndex: over.originalIndex ?? 0,
      }) as IPlaceable;

    it('keeps an unchanged one as it is and draws nothing over it', async () => {
      const bytes = await pdfWithAnnotations([
        { subtype: 'FreeText', contents: 'Alt' },
      ]);

      const out = await buildAnnotatedPdf({
        bytes,
        highlights: [],
        placeables: [imported()],
        threads: [],
      });

      expect(out.bytes).toBe(bytes);
    });

    it('removes one the user deleted', async () => {
      const out = await buildAnnotatedPdf({
        bytes: await pdfWithAnnotations([
          { subtype: 'FreeText', contents: 'Alt' },
          { subtype: 'Text', contents: 'Notiz' },
        ]),
        highlights: [],
        placeables: [imported({ wasDeleted: true })],
        threads: [],
      });

      expect(await annotContents(out.bytes)).toEqual(['Notiz']);
    });

    it('replaces one the user changed with what the viewer shows', async () => {
      const out = await buildAnnotatedPdf({
        bytes: await pdfWithAnnotations([
          { subtype: 'FreeText', contents: 'Alt' },
        ]),
        highlights: [],
        placeables: [imported({ wasEdited: true })],
        threads: [],
      });

      expect(await annotContents(out.bytes)).toEqual([]);
      expect(await pageContent(out.bytes, 0)).toContain(`<${hex('Neu')}>`);
    });

    it('counts them as the viewer does, without invisible or unviewed ones', async () => {
      const out = await buildAnnotatedPdf({
        bytes: await pdfWithAnnotations([
          { subtype: 'Square', contents: 'unsichtbar', flags: 1 },
          { subtype: 'FreeText', contents: 'ohne Ansicht', flags: 32 },
          { subtype: 'Text', contents: 'Notiz' },
          { subtype: 'Square', contents: 'erste' },
          { subtype: 'Circle', contents: 'zweite' },
        ]),
        highlights: [],
        placeables: [imported({ originalIndex: 1, wasDeleted: true })],
        threads: [],
      });

      expect(await annotContents(out.bytes)).toEqual([
        'unsichtbar',
        'ohne Ansicht',
        'Notiz',
        'erste',
      ]);
    });

    it('counts hidden ones, which pdf.js lists too', async () => {
      const out = await buildAnnotatedPdf({
        bytes: await pdfWithAnnotations([
          { subtype: 'Square', contents: 'versteckt', flags: 2 },
          { subtype: 'Square', contents: 'zweite' },
        ]),
        highlights: [],
        placeables: [imported({ originalIndex: 1, wasDeleted: true })],
        threads: [],
      });

      expect(await annotContents(out.bytes)).toEqual(['versteckt']);
    });

    it('removes one moved to another page from the page it came from', async () => {
      const out = await buildAnnotatedPdf({
        bytes: await pdfWithAnnotations([
          { subtype: 'FreeText', contents: 'Alt' },
        ]),
        highlights: [],
        placeables: [
          {
            ...imported({ wasEdited: true }),
            pageRange: new Set([1]),
            originalPage: 1,
            sourcePage: 0,
          },
        ],
        threads: [],
      });

      expect(await annotContents(out.bytes)).toEqual([]);
    });
  });

  it('leaves out an item it cannot draw and draws the rest', async () => {
    const out = await buildAnnotatedPdf({
      bytes: await blankPdf(),
      highlights: [],
      placeables: [
        {
          ...base,
          payloadType: 'image',
          payload: { base64: 'data:image/webp;base64,AAAA', opacity: 1 },
        } as IPlaceable,
        textBox('Rest'),
      ],
      threads: [],
    });

    expect(out.skipped).toBe(1);
    expect(await pageContent(out.bytes, 0)).toContain(`<${hex('Rest')}>`);
  });

  it('draws in a clean state after a page that leaves its transform changed', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    page.pushOperators(concatTransformationMatrix(2, 0, 0, 2, 0, 0));
    const bytes = await doc.save();

    const out = await buildAnnotatedPdf({
      bytes,
      highlights: [highlight()],
      placeables: [],
      threads: [],
    });

    const content = await pageContent(out.bytes, 0);
    const scaled = content.indexOf('2 0 0 2 0 0 cm');
    const restored = content.indexOf('Q', scaled);
    expect(content.startsWith('q')).toBe(true);
    expect(restored).toBeGreaterThan(scaled);
    expect(content.indexOf('1 0 0 1 60 704 cm')).toBeGreaterThan(restored);
  });

  it('turns a page rotated by 90° with the drawing', async () => {
    const out = await buildAnnotatedPdf({
      bytes: await blankPdf(1, 90),
      highlights: [highlight()],
      placeables: [textBox('Quer')],
      threads: [],
    });

    // The shown top left (0.1, 0.12 for the bottom edge) is (72, 80) in PDF
    // space, and both the highlight and the text run turned by 90°.
    const content = await pageContent(out.bytes, 0);
    expect(content).toContain('1 0 0 1 72 80 cm');
    expect(content).toMatch(/\S+ 1 -1 \S+ 0 0 cm/);
    expect(content).toMatch(/\S+ 1 -1 \S+ [\d.]+ 80 Tm/);
  });

  it('draws underlines and strikeouts as thin rules', async () => {
    const out = await buildAnnotatedPdf({
      bytes: await blankPdf(),
      highlights: [highlight({ type: 2 }), highlight({ type: 3, uuid: 'h2' })],
      placeables: [],
      threads: [],
    });

    // 1pt rules under (0.12) and through (0.11) the marked line, 300 wide.
    const content = await pageContent(out.bytes, 0);
    expect(content).toContain('1 0 0 1 60 703 cm');
    expect(content).toContain('1 0 0 1 60 711 cm');
    expect(content.match(/300 1 l/g)).toHaveLength(2);
  });

  it('writes CR LF text without stray characters', async () => {
    const { bytes: out } = await buildAnnotatedPdf({
      bytes: await blankPdf(),
      highlights: [],
      placeables: [textBox('A\r\nB\tC')],
      threads: [],
    });

    const content = await pageContent(out, 0);
    expect(content).toContain(`<${hex('A')}>`);
    expect(content).toContain(`<${hex('B C')}>`);
    expect(content).not.toContain('3F');
  });

  it('names users mentioned by id alone and counts only live replies', async () => {
    const { bytes: out } = await buildAnnotatedPdf({
      bytes: await blankPdf(),
      highlights: [],
      placeables: [],
      threads: [
        {
          payload: thread({
            comments: [
              {
                content:
                  'An <m-user-mention>{"userId":"macro|anna@example.com"}</m-user-mention>',
              },
              { content: 'weg', deleted_at: '2026-11-01' },
            ] as ThreadPayload['comments'],
            replyCount: 2,
          }),
          position: base.position,
          pageIndex: 0,
        },
      ],
    });

    const [note] = await annotContents(out);
    expect(note).toBe(
      `An @anna@example.com\n\n(2 more replies in ${APP_NAME})`
    );
  });

  it('adds every comment thread as a note with its comments', async () => {
    const { bytes: out } = await buildAnnotatedPdf({
      bytes: await blankPdf(),
      highlights: [highlight({ thread: thread() })],
      placeables: [],
      threads: [
        {
          payload: thread({
            threadId: 't2',
            comments: [
              {
                content:
                  'Siehe <m-user-mention>{"userId":"x","name":"Anna"}</m-user-mention>',
              },
            ] as ThreadPayload['comments'],
            replyCount: 3,
          }),
          position: base.position,
          pageIndex: 0,
        },
      ],
    });

    const annots = await pageAnnots(out, 0);
    expect(annots.map((a) => a.subtype)).toEqual(['/Text', '/Text']);
    expect(annots[0].text).toBe('Bitte prüfen\n\nErledigt');
    expect(annots[1].text).toContain('Siehe @Anna');
    expect(annots[1].text).toContain('3');
  });
});
