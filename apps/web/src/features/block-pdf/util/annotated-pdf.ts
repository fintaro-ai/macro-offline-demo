import {
  type Color,
  degrees,
  PDFDocument,
  type PDFFont,
  PDFHexString,
  PDFName,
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
  /** Note text for replies that were not loaded. */
  moreReplies?: (count: number) => string;
};

type Box = { x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };

const LINE_HEIGHT = 1.35;
const NOTE_SIZE = 20;
const RULE_WIDTH = 1;
const DEFAULT_HIGHLIGHT_ALPHA = 0.4;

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
 * any reader and any printer shows what the viewer shows. Returns the input
 * unchanged when there is nothing to add.
 */
export async function buildAnnotatedPdf(
  input: AnnotatedPdfInput
): Promise<Uint8Array> {
  const placeables = input.placeables.filter(isDrawable);
  const commented = input.highlights.filter((h) => h.thread);
  if (
    input.highlights.length === 0 &&
    placeables.length === 0 &&
    input.threads.length === 0
  ) {
    return input.bytes;
  }

  const doc = await PDFDocument.load(input.bytes);
  const fonts = new FontCache(doc);
  const pages = doc.getPages();
  const surface = (pageIndex: number) => {
    const page = pages[pageIndex];
    if (!page) return undefined;
    return new PageSurface(page);
  };
  const moreReplies =
    input.moreReplies ??
    ((count: number) => `(${count} more replies in Macro)`);

  for (const highlight of input.highlights) {
    surface(highlight.pageNum)?.highlight(highlight);
  }
  for (const placeable of placeables) {
    for (const pageIndex of placeable.pageRange) {
      const page = surface(pageIndex);
      if (page) await page.placeable(placeable, doc, fonts);
    }
  }
  for (const highlight of commented) {
    const rect = highlight.rects[0];
    if (!rect || !highlight.thread) continue;
    surface(highlight.pageNum)?.note(
      rect.left,
      rect.top,
      noteText(highlight.thread, moreReplies),
      doc
    );
  }
  for (const thread of input.threads) {
    surface(thread.pageIndex)?.note(
      thread.position.xPct,
      thread.position.yPct,
      noteText(thread.payload, moreReplies),
      doc
    );
  }

  return doc.save();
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

/** Draws on one page in viewer coordinates: fractions of the shown page. */
class PageSurface {
  private readonly box: Box;
  private readonly rotation: number;
  /** The shown page size in PDF units. */
  private readonly shown: { width: number; height: number };

  constructor(private readonly page: PDFPage) {
    this.box = page.getCropBox();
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

  async placeable(placeable: IPlaceable, doc: PDFDocument, fonts: FontCache) {
    const { xPct, yPct, widthPct, heightPct } = placeable.position;
    await match(placeable)
      .with(
        { payloadType: 'text-box' },
        { payloadType: 'free-text-annotation' },
        (p) => this.text(p.payload, placeable.position, fonts)
      )
      .with({ payloadType: 'signature' }, { payloadType: 'image' }, (p) =>
        this.image(p.payload, placeable.position, doc)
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

    lines.forEach((line, index) => {
      const baseline = index * lineHeight + (lineHeight - size) / 2 + ascent;
      const v = position.yPct + baseline / this.shown.height;
      if (v > position.yPct + position.heightPct) return;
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

  private async image(
    payload: IImage,
    position: IPlaceablePosition,
    doc: PDFDocument
  ) {
    const source = payload.base64;
    if (!source) return;
    const bytes = dataUrlBytes(source);
    const image = source.startsWith('data:image/jp')
      ? await doc.embedJpg(bytes)
      : await doc.embedPng(bytes);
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
  note(u: number, v: number, text: string, doc: PDFDocument) {
    if (!text) return;
    const { x, y } = this.at(u, v);
    const annotation = doc.context.obj({
      Type: 'Annot',
      Subtype: 'Text',
      Rect: [x, y - NOTE_SIZE, x + NOTE_SIZE, y],
      Contents: PDFHexString.fromText(text),
      Name: 'Comment',
      C: [0.98, 0.8, 0.08],
      // Print the note's icon with the page.
      F: 4,
    });
    this.page.node.addAnnot(doc.context.register(annotation));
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
    return Array.from(text, (char) => {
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

function toRgb(color: IColor): Color {
  return rgb(color.red / 255, color.green / 255, color.blue / 255);
}

function dataUrlBytes(dataUrl: string) {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

const MENTION_TAG = /<m-[a-z-]+>([\s\S]*?)<\/m-[a-z-]+>/g;
const LABEL_KEYS = ['name', 'label', 'documentName', 'text', 'title'] as const;

/** A mention chip as its label, or nothing when it has none. */
function mentionLabel(json: string) {
  try {
    const value: unknown = JSON.parse(json);
    if (typeof value !== 'object' || value === null) return '';
    for (const key of LABEL_KEYS) {
      const label = (value as Record<string, unknown>)[key];
      if (typeof label === 'string' && label) return label;
    }
  } catch {
    return '';
  }
  return '';
}

/** A comment's Markdown as plain text for a PDF note. */
export function commentPlainText(content: string) {
  return content
    .replace(MENTION_TAG, (_, json: string) => mentionLabel(json))
    .trim();
}

function noteText(
  thread: ThreadPayload,
  moreReplies: (count: number) => string
) {
  const comments = thread.comments
    .filter((comment) => !comment.deleted_at)
    .map((comment) => commentPlainText(comment.content))
    .filter(Boolean);
  const loadedReplies = Math.max(0, thread.comments.length - 1);
  const missing = (thread.replyCount ?? loadedReplies) - loadedReplies;
  if (missing > 0) comments.push(moreReplies(missing));
  return comments.join('\n\n');
}
