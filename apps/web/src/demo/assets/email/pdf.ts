/**
 * A small PDF writer for the demo's mail attachments (offers, invoices,
 * checklists): one or more A4 pages of Helvetica text, filled bars and rules.
 * WinAnsi covers German text; anything else is written as its closest ASCII.
 */
import { runtimeWorldText } from '../../seed/world/rewrite.ts';

export type PdfItem =
  | {
      kind: 'text';
      x: number;
      y: number;
      text: string;
      size?: number;
      bold?: boolean;
      color?: [number, number, number];
    }
  | {
      kind: 'rect';
      x: number;
      y: number;
      width: number;
      height: number;
      color: [number, number, number];
    }
  | {
      kind: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color?: [number, number, number];
      width?: number;
    };

export type PdfPage = PdfItem[];

const WIN_ANSI: Record<string, number> = {
  '€': 0x80,
  '‚': 0x82,
  '„': 0x84,
  '…': 0x85,
  '‘': 0x91,
  '’': 0x92,
  '“': 0x93,
  '”': 0x94,
  '•': 0x95,
  '–': 0x96,
  '—': 0x97,
  '™': 0x99,
  '©': 0xa9,
  '®': 0xae,
  '°': 0xb0,
  '·': 0xb7,
  '×': 0xd7,
  '÷': 0xf7,
};

const FALLBACK: Record<string, string> = {
  ı: 'i',
  č: 'c',
  Č: 'C',
  ł: 'l',
  ś: 's',
  ž: 'z',
  ň: 'n',
  ř: 'r',
  ě: 'e',
  '→': '->',
  '←': '<-',
  '✓': 'x',
};

/** A PDF string literal body: WinAnsi bytes, escaped. */
function pdfString(text: string): string {
  let out = '';
  for (const char of text) {
    const mapped = FALLBACK[char] ?? char;
    for (const part of mapped) {
      let code = WIN_ANSI[part] ?? part.codePointAt(0) ?? 63;
      if (code > 0xff) code = 63;
      if (part === '(' || part === ')' || part === '\\') {
        out += `\\${part}`;
      } else if (code < 0x20 || code > 0x7e) {
        out += `\\${code.toString(8).padStart(3, '0')}`;
      } else {
        out += part;
      }
    }
  }
  return out;
}

function rgb(color: [number, number, number] | undefined): string {
  const [r, g, b] = color ?? [0.12, 0.16, 0.2];
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`;
}

function pageStream(items: PdfPage): string {
  const ops: string[] = [];
  for (const item of items) {
    if (item.kind === 'rect') {
      ops.push(
        `${rgb(item.color)} rg ${item.x} ${item.y} ${item.width} ${item.height} re f`
      );
    } else if (item.kind === 'line') {
      ops.push(
        `${rgb(item.color ?? [0.8, 0.82, 0.85])} RG ${item.width ?? 0.8} w ${item.x1} ${item.y1} m ${item.x2} ${item.y2} l S`
      );
    } else {
      ops.push(
        `BT /${item.bold ? 'F2' : 'F1'} ${item.size ?? 10} Tf ${rgb(item.color)} rg ${item.x} ${item.y} Td (${pdfString(item.text)}) Tj ET`
      );
    }
  }
  return ops.join('\n');
}

/** The bytes of a PDF with these pages (A4, 595×842 pt, origin bottom left). */
export function writePdf(pages: PdfPage[], title: string): Uint8Array {
  const objects: string[] = [];
  const pageIds: number[] = [];
  // 1 catalog, 2 pages, 3 info, 4 regular font, 5 bold font, then page/content pairs.
  const firstPage = 6;
  pages.forEach((_page, index) => pageIds.push(firstPage + index * 2));

  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objects[3] = `<< /Title (${pdfString(title)}) /Producer (${pdfString(runtimeWorldText('Alpenblick Demo'))}) >>`;
  objects[4] =
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objects[5] =
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  pages.forEach((page, index) => {
    const pageId = firstPage + index * 2;
    const stream = pageStream(page);
    objects[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents ${pageId + 1} 0 R >>`;
    objects[pageId + 1] =
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });

  let body = '%PDF-1.4\n%âãÏÓ\n';
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = body.length;
    body += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = body.length;
  body += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) {
    body += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${objects.length} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  // Every character above is ASCII or a single byte, so offsets are bytes.
  const bytes = new Uint8Array(body.length);
  for (let index = 0; index < body.length; index++) {
    bytes[index] = body.charCodeAt(index) & 0xff;
  }
  return bytes;
}

export type PdfDocument = {
  /** The issuer's name, top left. */
  issuer: string;
  issuerLine: string;
  accent: [number, number, number];
  title: string;
  /** Right-hand meta lines ("Rechnungsnummer: …"). */
  meta: string[];
  /** Address block under the header. */
  recipient: string[];
  intro: string[];
  /** Optional table: header row, then rows; the last column is right aligned. */
  table?: { columns: string[]; widths: number[]; rows: string[][]; total?: string[] };
  outro: string[];
  footer: string;
};

const PAGE_LEFT = 56;
const PAGE_RIGHT = 539;
const LINE = 14;

/** A business letter layout: header bar, addresses, text, an optional table. */
export function businessPdf(doc: PdfDocument): Uint8Array {
  const page: PdfPage = [];
  page.push({ kind: 'rect', x: 0, y: 792, width: 595, height: 50, color: doc.accent });
  page.push({ kind: 'text', x: PAGE_LEFT, y: 812, text: doc.issuer, size: 16, bold: true, color: [1, 1, 1] });
  page.push({ kind: 'text', x: PAGE_LEFT, y: 798, text: doc.issuerLine, size: 8, color: [1, 1, 1] });

  let y = 750;
  for (const line of doc.recipient) {
    page.push({ kind: 'text', x: PAGE_LEFT, y, text: line, size: 10 });
    y -= LINE;
  }
  let metaY = 750;
  for (const line of doc.meta) {
    page.push({ kind: 'text', x: 360, y: metaY, text: line, size: 9, color: [0.3, 0.33, 0.38] });
    metaY -= 13;
  }

  y = Math.min(y, metaY) - 28;
  page.push({ kind: 'text', x: PAGE_LEFT, y, text: doc.title, size: 15, bold: true, color: doc.accent });
  y -= 26;
  for (const line of doc.intro) {
    page.push({ kind: 'text', x: PAGE_LEFT, y, text: line, size: 10 });
    y -= LINE;
  }

  if (doc.table) {
    y -= 10;
    const { columns, widths, rows, total } = doc.table;
    page.push({ kind: 'rect', x: PAGE_LEFT, y: y - 5, width: PAGE_RIGHT - PAGE_LEFT, height: 18, color: [0.93, 0.95, 0.96] });
    let x = PAGE_LEFT + 6;
    columns.forEach((column, index) => {
      page.push({ kind: 'text', x, y, text: column, size: 9, bold: true });
      x += widths[index] ?? 80;
    });
    y -= 20;
    for (const row of rows) {
      x = PAGE_LEFT + 6;
      row.forEach((cell, index) => {
        page.push({ kind: 'text', x, y, text: cell, size: 9 });
        x += widths[index] ?? 80;
      });
      page.push({ kind: 'line', x1: PAGE_LEFT, y1: y - 5, x2: PAGE_RIGHT, y2: y - 5 });
      y -= 18;
    }
    if (total) {
      y -= 4;
      x = PAGE_LEFT + 6;
      total.forEach((cell, index) => {
        page.push({ kind: 'text', x, y, text: cell, size: 10, bold: true });
        x += widths[index] ?? 80;
      });
      y -= 22;
    }
  }

  y -= 8;
  for (const line of doc.outro) {
    page.push({ kind: 'text', x: PAGE_LEFT, y, text: line, size: 10 });
    y -= LINE;
  }
  page.push({ kind: 'line', x1: PAGE_LEFT, y1: 60, x2: PAGE_RIGHT, y2: 60 });
  page.push({ kind: 'text', x: PAGE_LEFT, y: 46, text: doc.footer, size: 7, color: [0.45, 0.48, 0.52] });
  return writePdf([page], doc.title);
}
