// Branded Office files made in the browser: a letterhead as DOCX and an
// offer calculation as XLSX. Minimal OOXML packages, zipped with fflate
// (the app's zip library); Word, Excel, LibreOffice and Numbers open them.
import type { BrandKit } from '../../engine/types';
import type { TemplateDocument } from './templates';

const textEncoder = new TextEncoder();

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const RELS_TYPE =
  'http://schemas.openxmlformats.org/package/2006/relationships';
const DOCUMENT_REL =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function escapeXml(value: string): string {
  return value.replace(/[<>&"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/** `#192a6e` → `192A6E`, as OOXML writes colors. */
function hexColor(value: string): string {
  return value.replace('#', '').slice(0, 6).toUpperCase();
}

async function zip(files: Record<string, string>): Promise<Uint8Array> {
  const { zipSync } = await import('fflate');
  return zipSync(
    Object.fromEntries(
      Object.entries(files).map(([path, text]) => [
        path,
        textEncoder.encode(text),
      ])
    ),
    { level: 6 }
  );
}

/** Markdown-ish lines as plain paragraphs: `#` headings, `**` dropped. */
function paragraphs(markdown: string): { text: string; heading: boolean }[] {
  return markdown
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && line !== '---')
    .map((line) => ({
      heading: /^#{1,6}\s/.test(line),
      text: line
        .replace(/^#{1,6}\s/, '')
        .replace(/\*\*/g, '')
        .replace(/^>\s?/, ''),
    }));
}

/** A DOCX with the kit's fonts and colors in its styles. */
export async function brandedDocx(
  kit: BrandKit,
  document: TemplateDocument
): Promise<Uint8Array> {
  const heading = escapeXml(kit.typography.heading.family);
  const body = escapeXml(kit.typography.body.family);
  const primary = hexColor(kit.themes.light.primary);
  const text = hexColor(kit.themes.light.text);

  const styles = `${XML}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${body}" w:hAnsi="${body}" w:cs="${body}"/><w:color w:val="${text}"/><w:sz w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:rPr><w:rFonts w:ascii="${heading}" w:hAnsi="${heading}"/><w:b/><w:color w:val="${primary}"/><w:sz w:val="48"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="240"/></w:pPr><w:rPr><w:rFonts w:ascii="${heading}" w:hAnsi="${heading}"/><w:b/><w:color w:val="${primary}"/><w:sz w:val="30"/></w:rPr></w:style>
</w:styles>`;

  const paragraph = (value: string, style?: string) =>
    `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r><w:t xml:space="preserve">${escapeXml(value)}</w:t></w:r></w:p>`;
  const bodyXml = [
    paragraph(document.title, 'Title'),
    ...paragraphs(document.markdown).map((line) =>
      paragraph(line.text, line.heading ? 'Heading1' : undefined)
    ),
  ].join('');

  return await zip({
    '[Content_Types].xml': `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${RELS_TYPE}"><Relationship Id="rId1" Type="${DOCUMENT_REL}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `${XML}<Relationships xmlns="${RELS_TYPE}"><Relationship Id="rId1" Type="${DOCUMENT_REL}/styles" Target="styles.xml"/></Relationships>`,
    'word/styles.xml': styles,
    'word/document.xml': `${XML}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${bodyXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1134" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  });
}

export type SheetRow = readonly (string | number | { formula: string })[];

function columnName(index: number): string {
  return String.fromCharCode(65 + index);
}

/** An XLSX with one sheet: a header row in the brand color, then the rows. */
export async function brandedXlsx(
  kit: BrandKit,
  sheetName: string,
  header: readonly string[],
  rows: readonly SheetRow[]
): Promise<Uint8Array> {
  const primary = hexColor(kit.themes.light.primary);
  const onPrimary = hexColor(kit.themes.light.onPrimary);
  const font = escapeXml(kit.typography.body.family);

  const cell = (
    value: SheetRow[number],
    column: number,
    row: number,
    style: number
  ) => {
    const ref = `${columnName(column)}${row}`;
    if (typeof value === 'number')
      return `<c r="${ref}" s="${style === 0 ? 2 : style}"><v>${value}</v></c>`;
    if (typeof value === 'object')
      return `<c r="${ref}" s="2"><f>${escapeXml(value.formula)}</f></c>`;
    return `<c r="${ref}" t="inlineStr" s="${style}"><is><t>${escapeXml(value)}</t></is></c>`;
  };
  const sheetRows = [
    `<row r="1">${header.map((value, column) => cell(value, column, 1, 1)).join('')}</row>`,
    ...rows.map(
      (values, index) =>
        `<row r="${index + 2}">${values.map((value, column) => cell(value, column, index + 2, 0)).join('')}</row>`
    ),
  ].join('');

  return await zip({
    '[Content_Types].xml': `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${RELS_TYPE}"><Relationship Id="rId1" Type="${DOCUMENT_REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${DOCUMENT_REL}"><sheets><sheet name="${escapeXml(sheetName.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${RELS_TYPE}"><Relationship Id="rId1" Type="${DOCUMENT_REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${DOCUMENT_REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${XML}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00 &quot;€&quot;"/></numFmts><fonts count="2"><font><sz val="11"/><name val="${font}"/></font><font><b/><sz val="11"/><color rgb="FF${onPrimary}"/><name val="${font}"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${primary}"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="8" customWidth="1"/><col min="2" max="2" width="44" customWidth="1"/><col min="3" max="4" width="16" customWidth="1"/></cols><sheetData>${sheetRows}</sheetData></worksheet>`,
  });
}
