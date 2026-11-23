import {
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

    expect(out).toBe(bytes);
  });

  it('draws highlights on their page only', async () => {
    const bytes = await blankPdf(2);

    const out = await buildAnnotatedPdf({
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
    const out = await buildAnnotatedPdf({
      bytes: await blankPdf(),
      highlights: [],
      placeables: [textBox('Hallo Welt')],
      threads: [],
    });

    expect(await pageContent(out, 0)).toContain(`<${hex('Hallo')}`);
  });

  it('keeps German characters and drops characters the font lacks', async () => {
    const out = await buildAnnotatedPdf({
      bytes: await blankPdf(),
      highlights: [],
      placeables: [textBox('Größe 5 € ✓')],
      threads: [],
    });

    const content = await pageContent(out, 0);
    // WinAnsi: ö = F6, ß = DF, € = 80; ✓ is not in the font.
    expect(content).toContain('47 72 F6 DF 65'.replaceAll(' ', ''));
    expect(content).toContain('80');
    expect(content).toContain('3F');
  });

  it('skips deleted placeables', async () => {
    const out = await buildAnnotatedPdf({
      bytes: await blankPdf(),
      highlights: [],
      placeables: [textBox('Weg', { wasDeleted: true })],
      threads: [],
    });

    expect(await pageContent(out, 0)).not.toContain(hex('Weg'));
  });

  it('places a signature image', async () => {
    const out = await buildAnnotatedPdf({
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
    const out = await buildAnnotatedPdf({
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

  it('adds every comment thread as a note with its comments', async () => {
    const out = await buildAnnotatedPdf({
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
    expect(annots[1].text).toContain('Siehe Anna');
    expect(annots[1].text).toContain('3');
  });
});
