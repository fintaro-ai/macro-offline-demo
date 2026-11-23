import { APP_NAME } from '@core/constant/appName';
import {
  type Color,
  degrees,
  PDFDict,
  PDFDocument,
  type PDFFont,
  PDFHexString,
  PDFName,
  PDFNumber,
  type PDFPage,
  rgb,
  StandardFonts,
} from 'pdf-lib';
import { match } from 'ts-pattern';
import type { IColor } from '../model/Color';
import { HighlightType, type IHighlight } from '../model/Highlight';
import type { ThreadPayload } from '../type/comments';
import { ShapeType } from '../type/pdfJs';
import type {
  IImage,
  IPlaceable,
  IPlaceablePosition,
  IShape,
  ITextBox,
} from '../type/placeables';
import type { PdfMarkup } from './viewed-markup';

export type AnnotatedPdfInput = PdfMarkup & {
  /** The PDF as stored, without markup. */
  bytes: Uint8Array;
};

export type AnnotatedPdf = {
  bytes: Uint8Array;
  /** Markup items that could not be drawn and are missing from `bytes`. */
  skipped: number;
};

type Box = { x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };

const LINE_HEIGHT = 1.35;
const NOTE_SIZE = 20;
const RULE_WIDTH = 1;
const DEFAULT_HIGHLIGHT_ALPHA = 0.4;
/** Annotation subtypes the viewer turns into placeables, in its index order. */
const IMPORTED_SUBTYPES = ['FreeText', 'Circle', 'Square', 'Polygon'];
/** The Invisible and NoView flags: pdf.js lists neither, so neither counts. */
const UNLISTED_FLAGS = 1 | 32;

/**
 * Maps a point given as fractions of the page as the viewer shows it (origin
 * top left, after the page's rotation) to PDF user space.
 */
export function displayToPdf(
  box: Box,
  rotation: number,
  u: number,
  v: number
): Point {
  const r = normalizeRotation(rotation);
  const quarter = r === 90 || r === 270;
  const dx = u * (quarter ? box.height : box.width);
  const dy = v * (quarter ? box.width : box.height);
  return match(r)
    .with(90, () => ({ x: box.x + dy, y: box.y + dx }))
    .with(180, () => ({ x: box.x + box.width - dx, y: box.y + dy }))
    .with(270, () => ({
      x: box.x + box.width - dy,
      y: box.y + box.height - dx,
    }))
    .otherwise(() => ({ x: box.x + dx, y: box.y + box.height - dy }));
}

function normalizeRotation(rotation: number) {
  return (((Math.round(rotation / 90) * 90) % 360) + 360) % 360;
}

/**
 * The PDF with its markup drawn into the pages and its comments as notes, so
 * any reader and any printer shows what the viewer shows. Annotations the PDF
 * already holds stay as they are unless the user changed or deleted them.
 * Returns the input unchanged when there is nothing to add; an item that
 * cannot be drawn is left out and counted in `skipped`.
 */
export async function buildAnnotatedPdf(
  input: AnnotatedPdfInput
): Promise<AnnotatedPdf> {
  const replaced = input.placeables.filter(
    (p) => isImported(p) && (p.wasEdited || p.wasDeleted)
  );
  const placeables = input.placeables.filter(
    (p) => isDrawable(p) && (!isImported(p) || p.wasEdited)
  );
  const commented = input.highlights.filter((h) => h.thread);
  if (
    input.highlights.length === 0 &&
    placeables.length === 0 &&
    replaced.length === 0 &&
    input.threads.length === 0
  ) {
    return { bytes: input.bytes, skipped: 0 };
  }

  const doc = await PDFDocument.load(input.bytes);
  const fonts = new FontCache(doc);
  const pages = doc.getPages();
  const surfaces = new Map<number, PageSurface>();
  const surface = (pageIndex: number) => {
    const page = pages[pageIndex];
    if (!page) return undefined;
    let found = surfaces.get(pageIndex);
    if (!found) {
      found = new PageSurface(page, doc);
      surfaces.set(pageIndex, found);
    }
    return found;
  };

  let skipped = 0;
  const each = async <T>(items: T[], draw: (item: T) => unknown) => {
    for (const item of items) {
      try {
        await draw(item);
      } catch (error) {
        skipped += 1;
        console.error('Unable to draw a PDF markup item', error);
      }
    }
  };

  removeOriginals(doc, pages, replaced);
  await each(input.highlights, (highlight) =>
    surface(highlight.pageNum)?.highlight(highlight)
  );
  await each(placeables, async (placeable) => {
    for (const pageIndex of placeable.pageRange) {
      await surface(pageIndex)?.placeable(placeable, fonts);
    }
  });
  await each(commented, (highlight) => {
    const rect = highlight.rects[0];
    if (!rect || !highlight.thread) return;
    surface(highlight.pageNum)?.note(
      rect.left,
      rect.top,
      noteText(highlight.thread)
    );
  });
  await each(input.threads, (thread) =>
    surface(thread.pageIndex)?.note(
      thread.position.xPct,
      thread.position.yPct,
      noteText(thread.payload)
    )
  );

  return { bytes: await doc.save(), skipped };
}

function isDrawable(placeable: IPlaceable) {
  if (placeable.wasDeleted) return false;
  return match(placeable.payloadType)
    .with(
      'text-box',
      'free-text-annotation',
      'signature',
      'image',
      'shape',
      'shape-annotation',
      () => true
    )
    .otherwise(() => false);
}

/** Read from the PDF's own annotations, which stay in the file. */
function isImported(placeable: IPlaceable) {
  if (placeable.originalIndex < 0) return false;
  return match(placeable.payloadType)
    .with('free-text-annotation', 'shape-annotation', () => true)
    .otherwise(() => false);
}

/**
 * Removes the PDF's own annotations that the user changed or deleted, found by
 * the index the viewer gave them: the position among the page's listed
 * FreeText, Circle, Square and Polygon annotations.
 */
function removeOriginals(
  doc: PDFDocument,
  pages: PDFPage[],
  placeables: IPlaceable[]
) {
  const byPage = new Map<number, Set<number>>();
  for (const p of placeables) {
    const page = p.sourcePage ?? p.originalPage;
    const indices = byPage.get(page) ?? new Set<number>();
    indices.add(p.originalIndex);
    byPage.set(page, indices);
  }
  for (const [pageIndex, indices] of byPage) {
    const annots = pages[pageIndex]?.node.Annots();
    if (!annots) continue;
    const remove: number[] = [];
    let listed = -1;
    annots.asArray().forEach((ref, position) => {
      const dict = doc.context.lookupMaybe(ref, PDFDict);
      const subtype = dict?.lookup(PDFName.of('Subtype'));
      if (!dict || !(subtype instanceof PDFName)) return;
      if (!IMPORTED_SUBTYPES.includes(subtype.decodeText())) return;
      const flags = dict.lookup(PDFName.of('F'));
      if (flags instanceof PDFNumber && flags.asNumber() & UNLISTED_FLAGS) {
        return;
      }
      listed += 1;
      if (indices.has(listed)) remove.push(position);
    });
    for (const position of remove.reverse()) annots.remove(position);
  }
}

/** Draws on one page in viewer coordinates: fractions of the shown page. */
class PageSurface {
  private readonly box: Box;
  private readonly rotation: number;
  /** The shown page size in PDF units. */
  private readonly shown: { width: number; height: number };

  constructor(
    private readonly page: PDFPage,
    private readonly doc: PDFDocument
  ) {
    this.box = visibleBox(page);
    this.rotation = normalizeRotation(page.getRotation().angle);
    const quarter = this.rotation === 90 || this.rotation === 270;
    this.shown = quarter
      ? { width: this.box.height, height: this.box.width }
      : { width: this.box.width, height: this.box.height };
  }

  private at(u: number, v: number) {
    return displayToPdf(this.box, this.rotation, u, v);
  }

  /** The rectangle's bottom left corner, for pdf-lib's y-up drawing. */
  private rect(left: number, top: number, width: number, height: number) {
    return {
      ...this.at(left, top + height),
      width: width * this.shown.width,
      height: height * this.shown.height,
      rotate: degrees(this.rotation),
    };
  }

  highlight(highlight: IHighlight) {
    const color = toRgb(highlight.color);
    for (const r of highlight.rects) {
      match(highlight.type)
        .with(HighlightType.UNDERLINE, () => {
          const ruleHeight = RULE_WIDTH / this.shown.height;
          this.page.drawRectangle({
            ...this.rect(r.left, r.top + r.height, r.width, ruleHeight),
            color,
          });
        })
        .with(HighlightType.STRIKEOUT, () => {
          const ruleHeight = RULE_WIDTH / this.shown.height;
          this.page.drawRectangle({
            ...this.rect(r.left, r.top + r.height / 2, r.width, ruleHeight),
            color,
          });
        })
        .otherwise(() => {
          this.page.drawRectangle({
            ...this.rect(r.left, r.top, r.width, r.height),
            color,
            opacity: highlight.color.alpha ?? DEFAULT_HIGHLIGHT_ALPHA,
          });
        });
    }
  }

  async placeable(placeable: IPlaceable, fonts: FontCache) {
    const { xPct, yPct, widthPct, heightPct } = placeable.position;
    await match(placeable)
      .with(
        { payloadType: 'text-box' },
        { payloadType: 'free-text-annotation' },
        (p) => this.text(p.payload, placeable.position, fonts)
      )
      .with({ payloadType: 'signature' }, { payloadType: 'image' }, (p) =>
        this.image(p.payload, placeable.position)
      )
      .with(
        { payloadType: 'shape' },
        { payloadType: 'shape-annotation' },
        (p) => {
          this.shape(p.payload, xPct, yPct, widthPct, heightPct);
        }
      )
      .otherwise(() => undefined);
  }

  private async text(
    payload: ITextBox,
    position: IPlaceablePosition,
    fonts: FontCache
  ) {
    const font = await fonts.get(payload);
    const size = payload.fontSize;
    const color = toRgb(payload.color);
    const opacity = payload.color.alpha ?? 1;
    const maxWidth = position.widthPct * this.shown.width;
    const lineHeight = size * LINE_HEIGHT;
    const ascent = font.heightAtSize(size, { descender: false });
    const lines = wrapText(
      fonts.printable(font, payload.text),
      font,
      size,
      maxWidth
    );

    // Lines past the saved height stay: the viewer shows the box larger than
    // its saved size at most zoom levels, so the reader saw them.
    lines.forEach((line, index) => {
      const baseline = index * lineHeight + (lineHeight - size) / 2 + ascent;
      const v = position.yPct + baseline / this.shown.height;
      const origin = this.at(position.xPct, v);
      this.page.drawText(line, {
        ...origin,
        size,
        font,
        color,
        opacity,
        rotate: degrees(this.rotation),
      });
      if (payload.underlined && line.length > 0) {
        this.page.drawRectangle({
          ...this.rect(
            position.xPct,
            v + (size * 0.1) / this.shown.height,
            font.widthOfTextAtSize(line, size) / this.shown.width,
            RULE_WIDTH / this.shown.height
          ),
          color,
          opacity,
        });
      }
    });
  }

  private async image(payload: IImage, position: IPlaceablePosition) {
    const source = payload.base64;
    if (!source) return;
    const bytes = dataUrlBytes(source);
    const image = source.startsWith('data:image/jp')
      ? await this.doc.embedJpg(bytes)
      : await this.doc.embedPng(bytes);
    this.page.drawImage(image, {
      ...this.rect(
        position.xPct,
        position.yPct,
        position.widthPct,
        position.heightPct
      ),
      opacity: payload.opacity,
    });
  }

  private shape(
    payload: IShape,
    left: number,
    top: number,
    width: number,
    height: number
  ) {
    const fill = payload.redact ? rgb(0, 0, 0) : toRgb(payload.fillColor);
    const style = {
      color: fill,
      opacity: payload.redact ? 1 : (payload.fillColor.alpha ?? 1),
      borderColor: toRgb(payload.borderColor),
      borderOpacity: payload.borderColor.alpha ?? 1,
      borderWidth: payload.borderWidth ?? 0,
    };
    const box = this.rect(left, top, width, height);
    match(payload.shape)
      .with(ShapeType.CIRCLE, () => {
        const center = this.at(left + width / 2, top + height / 2);
        this.page.drawEllipse({
          ...center,
          xScale: box.width / 2,
          yScale: box.height / 2,
          rotate: box.rotate,
          ...style,
        });
      })
      .with(ShapeType.TRIANGLE, () => {
        const w = box.width;
        const h = box.height;
        this.page.drawSvgPath(`M ${w / 2} 0 L ${w} ${h} L 0 ${h} Z`, {
          ...this.at(left, top),
          rotate: box.rotate,
          ...style,
        });
      })
      .otherwise(() => {
        this.page.drawRectangle({ ...box, ...style });
      });
  }

  /** A sticky note at a spot, with the thread's comments as its text. */
  note(u: number, v: number, text: string) {
    if (!text) return;
    // The icon's box below and right of the spot as shown, kept on the page.
    const du = NOTE_SIZE / this.shown.width;
    const dv = NOTE_SIZE / this.shown.height;
    const left = Math.min(Math.max(u, 0), 1 - du);
    const top = Math.min(Math.max(v, 0), 1 - dv);
    const a = this.at(left, top);
    const b = this.at(left + du, top + dv);
    const { context } = this.doc;
    const annotation = context.obj({
      Type: 'Annot',
      Subtype: 'Text',
      Rect: [
        Math.min(a.x, b.x),
        Math.min(a.y, b.y),
        Math.max(a.x, b.x),
        Math.max(a.y, b.y),
      ],
      Contents: PDFHexString.fromText(text),
      Name: 'Comment',
      C: [0.98, 0.8, 0.08],
      // Print the note's icon with the page.
      F: 4,
    });
    this.page.node.addAnnot(context.register(annotation));
    this.page.node.set(PDFName.of('Tabs'), PDFName.of('S'));
  }
}

/** Standard fonts by family and style, and which characters they can draw. */
class FontCache {
  private readonly fonts = new Map<StandardFonts, Promise<PDFFont>>();
  private readonly drawable = new Map<PDFFont, Map<string, boolean>>();

  constructor(private readonly doc: PDFDocument) {}

  get(payload: Pick<ITextBox, 'fontFamily' | 'bold' | 'italic'>) {
    const name = standardFont(payload);
    let font = this.fonts.get(name);
    if (!font) {
      font = this.doc.embedFont(name);
      this.fonts.set(name, font);
    }
    return font;
  }

  /** The text with characters the font cannot encode replaced by `?`. */
  printable(font: PDFFont, text: string) {
    let known = this.drawable.get(font);
    if (!known) {
      known = new Map();
      this.drawable.set(font, known);
    }
    const cache = known;
    const plain = text.replace(/\r\n?/g, '\n').replace(/\t/g, ' ');
    return Array.from(plain, (char) => {
      if (char === '\n') return char;
      let ok = cache.get(char);
      if (ok === undefined) {
        ok = canEncode(font, char);
        cache.set(char, ok);
      }
      return ok ? char : '?';
    }).join('');
  }
}

function canEncode(font: PDFFont, char: string) {
  try {
    font.encodeText(char);
    return true;
  } catch {
    return false;
  }
}

function standardFont({
  fontFamily,
  bold,
  italic,
}: Pick<ITextBox, 'fontFamily' | 'bold' | 'italic'>): StandardFonts {
  const family = fontFamily.toLowerCase();
  if (family.includes('courier') || family.includes('mono')) {
    if (bold && italic) return StandardFonts.CourierBoldOblique;
    if (bold) return StandardFonts.CourierBold;
    if (italic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  }
  const sans =
    family.includes('sans') ||
    family.includes('arial') ||
    family.includes('helvetica') ||
    family.includes('inter');
  if (sans) {
    if (bold && italic) return StandardFonts.HelveticaBoldOblique;
    if (bold) return StandardFonts.HelveticaBold;
    if (italic) return StandardFonts.HelveticaOblique;
    return StandardFonts.Helvetica;
  }
  if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
  if (bold) return StandardFonts.TimesRomanBold;
  if (italic) return StandardFonts.TimesRomanItalic;
  return StandardFonts.TimesRoman;
}

/** Lines as the text box wraps them: at newlines and between words. */
function wrapText(text: string, font: PDFFont, size: number, maxWidth: number) {
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      const candidate = line ? `${line} ${word}` : word;
      if (line && font.widthOfTextAtSize(candidate, size) > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push(line);
  }
  return lines;
}

/**
 * The part of the page a viewer shows: the crop box within the media box,
 * whichever way round their corners are written.
 */
function visibleBox(page: PDFPage): Box {
  const crop = normalizeBox(page.getCropBox());
  const media = normalizeBox(page.getMediaBox());
  const x = Math.max(crop.x, media.x);
  const y = Math.max(crop.y, media.y);
  const width = Math.min(crop.x + crop.width, media.x + media.width) - x;
  const height = Math.min(crop.y + crop.height, media.y + media.height) - y;
  if (width <= 0 || height <= 0) return media;
  return { x, y, width, height };
}

function normalizeBox(box: Box): Box {
  return {
    x: Math.min(box.x, box.x + box.width),
    y: Math.min(box.y, box.y + box.height),
    width: Math.abs(box.width),
    height: Math.abs(box.height),
  };
}

function toRgb(color: IColor): Color {
  return rgb(color.red / 255, color.green / 255, color.blue / 255);
}

function dataUrlBytes(dataUrl: string) {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

const MENTION_TAG = /<(m-[a-z-]+)>([\s\S]*?)<\/\1>/g;
const LABEL_KEYS = [
  'name',
  'label',
  'documentName',
  'text',
  'title',
  'email',
] as const;
const MACRO_USER_PREFIX = 'macro|';

/**
 * A mention chip as its label. User chips may carry only their id, which is
 * the user's address after the `macro|` prefix.
 */
function mentionLabel(tag: string, json: string) {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return '';
  }
  if (typeof value !== 'object' || value === null) return '';
  const fields = value as Record<string, unknown>;
  const userId = fields.userId;
  const label =
    LABEL_KEYS.map((key) => fields[key]).find(
      (field): field is string => typeof field === 'string' && field !== ''
    ) ??
    (typeof userId === 'string' ? userId.replace(MACRO_USER_PREFIX, '') : '');
  if (!label) return '';
  return tag === 'm-user-mention' ? `@${label}` : label;
}

/** A comment's Markdown as plain text for a PDF note. */
function commentPlainText(content: string) {
  return content
    .replace(MENTION_TAG, (_, tag: string, json: string) =>
      mentionLabel(tag, json)
    )
    .trim();
}

function noteText(thread: ThreadPayload) {
  const [root, ...replies] = thread.comments;
  const comments = thread.comments
    .filter((comment) => !comment.deleted_at)
    .map((comment) => commentPlainText(comment.content))
    .filter(Boolean);
  const loadedReplies = replies.filter((reply) => !reply.deleted_at).length;
  const missing = root
    ? (thread.replyCount ?? loadedReplies) - loadedReplies
    : 0;
  if (missing > 0) comments.push(`(${missing} more replies in ${APP_NAME})`);
  return comments.join('\n\n');
}
