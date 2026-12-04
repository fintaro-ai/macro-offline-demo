"""Builds the documents domain's sample files (German and English).

    python3 apps/web/src/demo/assets/documents-editors/source/build.py

Writes `<key>.<de|en>.<ext>` next to this folder: PDFs (reportlab), Word
(python-docx), PowerPoint (python-pptx), Excel (openpyxl), images (Pillow)
and a short video (ffmpeg), plus `renditions/<key>.<de|en>.pdf`, the PDF each
Word file converts to (LibreOffice), which the PDF viewer shows for it. Everything is fictional (Alpenblick world,
`.example` domains). The outputs are committed; the demo build does not run
this script.
"""

from __future__ import annotations

import io
import math
import os
import random
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

from content import DOCX, PDF, PPTX, XLSX  # noqa: E402

LANGS = ("de", "en")

COMPANY = {
    "name": "Alpenblick Software GmbH",
    "address": "Mariahilfer Straße 123/4 · 1060 Wien · Österreich",
    "address_en": "Mariahilfer Straße 123/4 · 1060 Vienna · Austria",
    "register": "FN 512345 x · HG Wien · UID ATU 12345678",
    "register_en": "Company reg. FN 512345 x · Commercial Court Vienna · VAT ATU 12345678",
    "web": "alpenblick.example · office@alpenblick.example · +43 1 555 0100",
}

ACCENT = (0x1F / 255, 0x4E / 255, 0x79 / 255)
ACCENT_HEX = "1F4E79"


def localized(value, lang):
    if isinstance(value, dict) and set(value) == {"de", "en"}:
        return localized(value[lang], lang)
    if isinstance(value, dict):
        return {key: localized(item, lang) for key, item in value.items()}
    if isinstance(value, list):
        return [localized(item, lang) for item in value]
    if isinstance(value, tuple):
        return tuple(localized(item, lang) for item in value)
    return value


# ---------------------------------------------------------------- PDF

def build_pdf(key, spec, lang):
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_RIGHT
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import (
        KeepTogether,
        ListFlowable,
        ListItem,
        PageBreak,
        Paragraph,
        SimpleDocTemplate,
        Spacer,
        Table,
        TableStyle,
    )

    styles = getSampleStyleSheet()
    base = ParagraphStyle(
        "base", parent=styles["Normal"], fontName="Helvetica", fontSize=9.5, leading=13.5
    )
    small = ParagraphStyle("small", parent=base, fontSize=8, leading=10.5, textColor=colors.HexColor("#555555"))
    title = ParagraphStyle(
        "title", parent=base, fontName="Helvetica-Bold", fontSize=18, leading=23,
        textColor=colors.HexColor("#" + ACCENT_HEX), spaceAfter=4,
    )
    subtitle = ParagraphStyle("subtitle", parent=base, fontSize=10.5, leading=14, textColor=colors.HexColor("#444444"))
    h1 = ParagraphStyle("h1", parent=base, fontName="Helvetica-Bold", fontSize=12.5, leading=16, spaceBefore=10, spaceAfter=4, textColor=colors.HexColor("#" + ACCENT_HEX))
    h2 = ParagraphStyle("h2", parent=base, fontName="Helvetica-Bold", fontSize=10.5, leading=14, spaceBefore=6, spaceAfter=2)
    cell = ParagraphStyle("cell", parent=base, fontSize=8.8, leading=11.5)
    cell_bold = ParagraphStyle("cellb", parent=cell, fontName="Helvetica-Bold")
    cell_right = ParagraphStyle("cellr", parent=cell, alignment=TA_RIGHT)
    cell_right_bold = ParagraphStyle("cellrb", parent=cell_right, fontName="Helvetica-Bold")

    doc_title = localized(spec["title"], lang)
    buffer = io.BytesIO()
    footer_text = localized(spec.get("footer", ""), lang)

    def decorate(canvas, document):
        canvas.saveState()
        width, height = A4
        canvas.setFillColorRGB(*ACCENT)
        canvas.rect(0, height - 9 * mm, width, 9 * mm, fill=1, stroke=0)
        canvas.setFillColorRGB(1, 1, 1)
        canvas.setFont("Helvetica-Bold", 9)
        canvas.drawString(18 * mm, height - 6 * mm, spec.get("letterhead", COMPANY["name"]))
        canvas.setFont("Helvetica", 8)
        canvas.drawRightString(width - 18 * mm, height - 6 * mm, doc_title[:90])
        canvas.setFillColor(colors.HexColor("#666666"))
        canvas.setFont("Helvetica", 7.2)
        canvas.drawString(18 * mm, 11 * mm, COMPANY["register"] if lang == "de" else COMPANY["register_en"])
        canvas.drawString(18 * mm, 7.5 * mm, footer_text or COMPANY["web"])
        page_label = "Seite" if lang == "de" else "Page"
        canvas.drawRightString(width - 18 * mm, 7.5 * mm, f"{page_label} {document.page}")
        canvas.restoreState()

    story = []
    story.append(Paragraph(doc_title, title))
    if spec.get("subtitle"):
        story.append(Paragraph(localized(spec["subtitle"], lang), subtitle))
    story.append(Spacer(1, 6))

    def para_text(text):
        return text.replace("&", "&amp;").replace("**", "")

    for block in spec["blocks"]:
        kind = block[0]
        value = localized(block[1], lang) if len(block) > 1 else None
        if kind == "h1":
            story.append(Paragraph(para_text(value), h1))
        elif kind == "h2":
            story.append(Paragraph(para_text(value), h2))
        elif kind == "p":
            story.append(Paragraph(para_text(value), base))
            story.append(Spacer(1, 4))
        elif kind == "small":
            story.append(Paragraph(para_text(value), small))
            story.append(Spacer(1, 4))
        elif kind == "bullets":
            items = [ListItem(Paragraph(para_text(item), base), leftIndent=12) for item in value]
            story.append(ListFlowable(items, bulletType="bullet", start="•", leftIndent=12, bulletFontSize=8))
            story.append(Spacer(1, 4))
        elif kind == "numbered":
            items = [ListItem(Paragraph(para_text(item), base), leftIndent=14) for item in value]
            story.append(ListFlowable(items, bulletType="1", leftIndent=14))
            story.append(Spacer(1, 4))
        elif kind == "kv":
            rows = [[Paragraph(para_text(k), cell_bold), Paragraph(para_text(v), cell)] for k, v in value]
            table = Table(rows, colWidths=[48 * mm, 126 * mm])
            table.setStyle(TableStyle([
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
                ("TOPPADDING", (0, 0), (-1, -1), 2),
            ]))
            story.append(table)
            story.append(Spacer(1, 6))
        elif kind == "address":
            left, right = value
            rows = [[Paragraph("<br/>".join(para_text(x) for x in left), base),
                     Paragraph("<br/>".join(para_text(x) for x in right), cell_right)]]
            table = Table(rows, colWidths=[100 * mm, 74 * mm])
            table.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))
            story.append(table)
            story.append(Spacer(1, 10))
        elif kind == "table":
            columns = value["columns"]
            rows = value["rows"]
            widths = value.get("widths")
            right = set(value.get("right", []))
            total_rows = set(value.get("bold_rows", []))
            data = [[Paragraph(para_text(c), cell_bold if i not in right else cell_right_bold) for i, c in enumerate(columns)]]
            for r_index, row in enumerate(rows):
                bold = r_index in total_rows or (r_index - len(rows)) in total_rows
                data.append([
                    Paragraph(para_text(str(c)), (cell_right_bold if bold else cell_right) if i in right else (cell_bold if bold else cell))
                    for i, c in enumerate(row)
                ])
            total = 174
            col_widths = [w * mm for w in widths] if widths else [total / len(columns) * mm] * len(columns)
            table = Table(data, colWidths=col_widths, repeatRows=1)
            table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E8EEF5")),
                ("LINEBELOW", (0, 0), (-1, 0), 0.8, colors.HexColor("#" + ACCENT_HEX)),
                ("LINEBELOW", (0, 1), (-1, -1), 0.25, colors.HexColor("#CCCCCC")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]))
            story.append(table)
            story.append(Spacer(1, 8))
        elif kind == "signature":
            cells = [[Paragraph("<br/><br/>________________________<br/>" + para_text(x), base) for x in value]]
            table = Table(cells, colWidths=[174 / len(value) * mm] * len(value))
            story.append(KeepTogether([Spacer(1, 14), table]))
        elif kind == "spacer":
            story.append(Spacer(1, block[1]))
        elif kind == "pagebreak":
            story.append(PageBreak())
        else:
            raise ValueError(f"unknown block {kind} in {key}")

    document = SimpleDocTemplate(
        buffer, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm,
        topMargin=18 * mm, bottomMargin=18 * mm, title=doc_title,
        author=spec.get("author", COMPANY["name"]), subject=doc_title,
        creator="Alpenblick Software GmbH",
    )
    document.build(story, onFirstPage=decorate, onLaterPages=decorate)
    return buffer.getvalue()


# ---------------------------------------------------------------- DOCX

def build_docx(key, spec, lang):
    from docx import Document
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Pt, RGBColor

    document = Document()
    styles = document.styles
    styles["Normal"].font.name = "Calibri"
    styles["Normal"].font.size = Pt(10.5)
    for name, size in (("Title", 22), ("Heading 1", 14), ("Heading 2", 12)):
        styles[name].font.color.rgb = RGBColor.from_string(ACCENT_HEX)
        styles[name].font.size = Pt(size)
    core = document.core_properties
    core.title = localized(spec["title"], lang)
    core.author = spec.get("author", "Alpenblick Software GmbH")
    core.company = "Alpenblick Software GmbH" if hasattr(core, "company") else None

    section = document.sections[0]
    header = section.header.paragraphs[0]
    header.text = f"Alpenblick Software GmbH · {localized(spec['title'], lang)}"
    header.runs[0].font.size = Pt(8)
    header.runs[0].font.color.rgb = RGBColor(0x66, 0x66, 0x66)
    footer = section.footer.paragraphs[0]
    footer.text = COMPANY["register"] if lang == "de" else COMPANY["register_en"]
    footer.runs[0].font.size = Pt(7.5)
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER

    document.add_paragraph(localized(spec["title"], lang), style="Title")
    if spec.get("subtitle"):
        sub = document.add_paragraph(localized(spec["subtitle"], lang))
        sub.runs[0].italic = True

    def add_rich(paragraph, text):
        parts = text.split("**")
        for index, part in enumerate(parts):
            if part:
                run = paragraph.add_run(part)
                run.bold = index % 2 == 1

    for block in spec["blocks"]:
        kind = block[0]
        value = localized(block[1], lang) if len(block) > 1 else None
        if kind == "h1":
            document.add_heading(value, level=1)
        elif kind == "h2":
            document.add_heading(value, level=2)
        elif kind in ("p", "small"):
            add_rich(document.add_paragraph(), value)
        elif kind == "bullets":
            for item in value:
                add_rich(document.add_paragraph(style="List Bullet"), item)
        elif kind == "numbered":
            for item in value:
                add_rich(document.add_paragraph(style="List Number"), item)
        elif kind == "checklist":
            for done, item in value:
                add_rich(document.add_paragraph(), ("☒ " if done else "☐ ") + item)
        elif kind == "kv":
            table = document.add_table(rows=0, cols=2)
            table.style = "Light List Accent 1"
            for k, v in value:
                row = table.add_row().cells
                row[0].text = k
                row[1].text = v
                row[0].paragraphs[0].runs[0].bold = True
            document.add_paragraph()
        elif kind == "table":
            columns = value["columns"]
            table = document.add_table(rows=1, cols=len(columns))
            table.style = "Light Grid Accent 1"
            for index, column in enumerate(columns):
                table.rows[0].cells[index].text = column
            for row in value["rows"]:
                cells = table.add_row().cells
                for index, item in enumerate(row):
                    cells[index].text = str(item)
            document.add_paragraph()
        elif kind == "signature":
            table = document.add_table(rows=1, cols=len(value))
            for index, item in enumerate(value):
                table.rows[0].cells[index].text = "\n\n______________________\n" + item
        elif kind == "pagebreak":
            document.add_page_break()
        elif kind in ("spacer", "address"):
            if kind == "address":
                left, right = value
                document.add_paragraph("\n".join(left))
                p = document.add_paragraph("\n".join(right))
                p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        else:
            raise ValueError(f"unknown block {kind} in {key}")
    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


# ---------------------------------------------------------------- PPTX

def build_pptx(key, spec, lang):
    from pptx import Presentation
    from pptx.chart.data import CategoryChartData
    from pptx.dml.color import RGBColor
    from pptx.enum.chart import XL_CHART_TYPE, XL_LEGEND_POSITION
    from pptx.enum.shapes import MSO_SHAPE
    from pptx.util import Emu, Inches, Pt

    deck = Presentation()
    deck.slide_width = Inches(13.333)
    deck.slide_height = Inches(7.5)
    accent = RGBColor.from_string(ACCENT_HEX)
    blank = deck.slide_layouts[6]

    def text_box(slide, left, top, width, height, text, size=18, bold=False, color=None, align=None):
        box = slide.shapes.add_textbox(left, top, width, height)
        frame = box.text_frame
        frame.word_wrap = True
        lines = text if isinstance(text, list) else [text]
        for index, line in enumerate(lines):
            paragraph = frame.paragraphs[0] if index == 0 else frame.add_paragraph()
            run = paragraph.add_run()
            run.text = line
            run.font.size = Pt(size)
            run.font.bold = bold
            run.font.name = "Calibri"
            if color is not None:
                run.font.color.rgb = color
            if align is not None:
                paragraph.alignment = align
            paragraph.space_after = Pt(6)
        return box

    def chrome(slide, title, number):
        bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, deck.slide_width, Inches(0.18))
        bar.fill.solid(); bar.fill.fore_color.rgb = accent; bar.line.fill.background()
        text_box(slide, Inches(0.6), Inches(0.4), Inches(12), Inches(0.9), title, 30, True, accent)
        text_box(slide, Inches(0.6), Inches(7.0), Inches(8), Inches(0.4), "Alpenblick Software GmbH · " + localized(spec["title"], lang), 10, False, RGBColor(0x88, 0x88, 0x88))
        text_box(slide, Inches(12.2), Inches(7.0), Inches(0.8), Inches(0.4), str(number), 10, False, RGBColor(0x88, 0x88, 0x88))

    for number, slide_spec in enumerate(spec["slides"], start=1):
        slide = deck.slides.add_slide(blank)
        kind = slide_spec["kind"]
        title = localized(slide_spec.get("title", ""), lang)
        if kind == "cover":
            bg = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, deck.slide_width, deck.slide_height)
            bg.fill.solid(); bg.fill.fore_color.rgb = accent; bg.line.fill.background()
            white = RGBColor(0xFF, 0xFF, 0xFF)
            text_box(slide, Inches(0.9), Inches(2.3), Inches(11.5), Inches(1.4), title, 44, True, white)
            text_box(slide, Inches(0.9), Inches(3.8), Inches(11.5), Inches(1.0), localized(slide_spec["subtitle"], lang), 22, False, white)
            text_box(slide, Inches(0.9), Inches(6.2), Inches(11.5), Inches(0.6), localized(slide_spec.get("footer", ""), lang), 14, False, white)
        elif kind == "bullets":
            chrome(slide, title, number)
            text_box(slide, Inches(0.8), Inches(1.6), Inches(11.8), Inches(5.2), ["• " + item for item in localized(slide_spec["items"], lang)], 22)
        elif kind == "kpis":
            chrome(slide, title, number)
            kpis = localized(slide_spec["kpis"], lang)
            width = Inches(12.0 / len(kpis))
            for index, (value, label) in enumerate(kpis):
                left = Inches(0.7) + width * index
                card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, left, Inches(2.0), width - Inches(0.3), Inches(2.6))
                card.fill.solid(); card.fill.fore_color.rgb = RGBColor(0xE8, 0xEE, 0xF5); card.line.fill.background()
                text_box(slide, left + Inches(0.2), Inches(2.4), width - Inches(0.7), Inches(1.1), value, 40, True, accent)
                text_box(slide, left + Inches(0.2), Inches(3.5), width - Inches(0.7), Inches(1.0), label, 16)
            if slide_spec.get("note"):
                text_box(slide, Inches(0.8), Inches(5.2), Inches(11.8), Inches(1.4), localized(slide_spec["note"], lang), 16, False, RGBColor(0x44, 0x44, 0x44))
        elif kind == "chart":
            chrome(slide, title, number)
            data = CategoryChartData()
            data.categories = localized(slide_spec["categories"], lang)
            for name, values in localized(slide_spec["series"], lang):
                data.add_series(name, values)
            chart_type = {
                "bar": XL_CHART_TYPE.COLUMN_CLUSTERED,
                "line": XL_CHART_TYPE.LINE_MARKERS,
                "stacked": XL_CHART_TYPE.COLUMN_STACKED,
                "pie": XL_CHART_TYPE.PIE,
            }[slide_spec.get("chart", "bar")]
            frame = slide.shapes.add_chart(chart_type, Inches(0.8), Inches(1.5), Inches(8.2), Inches(5.2), data)
            chart = frame.chart
            chart.has_legend = True
            chart.legend.position = XL_LEGEND_POSITION.BOTTOM
            chart.legend.include_in_layout = False
            if slide_spec.get("chart", "bar") != "pie":
                chart.series[0].format.fill.solid() if slide_spec.get("chart") != "line" else None
                if slide_spec.get("chart") != "line":
                    chart.series[0].format.fill.fore_color.rgb = accent
            text_box(slide, Inches(9.3), Inches(1.7), Inches(3.6), Inches(5.0), ["• " + item for item in localized(slide_spec.get("notes", []), lang)], 15)
        elif kind == "table":
            chrome(slide, title, number)
            table_spec = localized(slide_spec["table"], lang)
            rows = len(table_spec["rows"]) + 1
            cols = len(table_spec["columns"])
            shape = slide.shapes.add_table(rows, cols, Inches(0.8), Inches(1.6), Inches(11.8), Inches(0.5) * rows)
            table = shape.table
            for c, column in enumerate(table_spec["columns"]):
                table.cell(0, c).text = column
            for r, row in enumerate(table_spec["rows"], start=1):
                for c, item in enumerate(row):
                    table.cell(r, c).text = str(item)
            for r in range(rows):
                for c in range(cols):
                    for paragraph in table.cell(r, c).text_frame.paragraphs:
                        for run in paragraph.runs:
                            run.font.size = Pt(15)
        elif kind == "timeline":
            chrome(slide, title, number)
            steps = localized(slide_spec["steps"], lang)
            line = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0.9), Inches(3.55), Inches(11.6), Inches(0.08))
            line.fill.solid(); line.fill.fore_color.rgb = accent; line.line.fill.background()
            step_width = 11.6 / len(steps)
            for index, (when, what) in enumerate(steps):
                left = Inches(0.9 + step_width * index)
                dot = slide.shapes.add_shape(MSO_SHAPE.OVAL, left + Inches(0.2), Inches(3.38), Inches(0.42), Inches(0.42))
                dot.fill.solid(); dot.fill.fore_color.rgb = accent; dot.line.fill.background()
                text_box(slide, left, Inches(2.4), Inches(step_width - 0.1), Inches(0.8), when, 18, True, accent)
                text_box(slide, left, Inches(4.1), Inches(step_width - 0.2), Inches(2.4), what, 15)
        else:
            raise ValueError(f"unknown slide {kind} in {key}")
        if slide_spec.get("notes_text"):
            slide.notes_slide.notes_text_frame.text = localized(slide_spec["notes_text"], lang)
    buffer = io.BytesIO()
    deck.save(buffer)
    return buffer.getvalue()


# ---------------------------------------------------------------- XLSX

def build_xlsx(key, spec, lang):
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter

    workbook = Workbook()
    workbook.remove(workbook.active)
    header_fill = PatternFill("solid", fgColor=ACCENT_HEX)
    thin = Side(style="thin", color="DDDDDD")
    for sheet_spec in spec["sheets"]:
        sheet = workbook.create_sheet(localized(sheet_spec["name"], lang)[:31])
        columns = localized(sheet_spec["columns"], lang)
        sheet.append(columns)
        for cell in sheet[1]:
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = header_fill
            cell.alignment = Alignment(vertical="center", wrap_text=True)
        for row in localized(sheet_spec["rows"], lang):
            sheet.append(row)
        for formula_row in sheet_spec.get("totals", []):
            sheet.append(localized(formula_row, lang))
            for cell in sheet[sheet.max_row]:
                cell.font = Font(bold=True)
        for index, width in enumerate(sheet_spec.get("widths", []), start=1):
            sheet.column_dimensions[get_column_letter(index)].width = width
        for column, number_format in sheet_spec.get("formats", {}).items():
            for cell in sheet[column][1:]:
                cell.number_format = number_format
        for row in sheet.iter_rows(min_row=2):
            for cell in row:
                cell.border = Border(bottom=thin)
        sheet.freeze_panes = "A2"
        sheet.auto_filter.ref = f"A1:{get_column_letter(len(columns))}{sheet.max_row}"
    workbook.properties.creator = "Alpenblick Software GmbH"
    workbook.properties.title = localized(spec["title"], lang)
    buffer = io.BytesIO()
    workbook.save(buffer)
    return buffer.getvalue()


# ---------------------------------------------------------------- main

BUILDERS = {"pdf": (PDF, build_pdf), "docx": (DOCX, build_docx), "pptx": (PPTX, build_pptx), "xlsx": (XLSX, build_xlsx)}


def build_renditions(only):
    """Converts the Word files to the PDFs the viewer opens them through."""
    sources = sorted(
        os.path.join(OUT, name)
        for name in os.listdir(OUT)
        if name.endswith(".docx") and (not only or name.split(".")[0] in only)
    )
    if not sources:
        return
    target = os.path.join(OUT, "renditions")
    os.makedirs(target, exist_ok=True)
    with tempfile.TemporaryDirectory() as profile:
        subprocess.run(
            [
                "soffice",
                "--headless",
                f"-env:UserInstallation=file://{profile}",
                "--convert-to",
                "pdf",
                "--outdir",
                target,
                *sources,
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
    print(f"{target} {len(sources)} renditions")


def main():
    only = set(sys.argv[1:])
    for extension, (specs, build) in BUILDERS.items():
        for key, spec in specs.items():
            if only and key not in only:
                continue
            for lang in LANGS:
                data = build(key, spec, lang)
                path = os.path.join(OUT, f"{key}.{lang}.{extension}")
                with open(path, "wb") as handle:
                    handle.write(data)
                print(f"{path} {len(data)} bytes")
    build_renditions(only)
    if not only or "media" in only:
        import media

        media.build(OUT)


if __name__ == "__main__":
    main()
