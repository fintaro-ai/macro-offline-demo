"""Builds the Contracts sample PDFs (German and English).

    python3 apps/web/src/demo/assets/contracts/source/build.py

Writes `<key>.<de|en>.pdf` next to this folder and `manifest.json` with each
file's page count, SHA-256 and the boxes of its signature block (fractions of
the page, top left origin), which the seed places its fields on. Templates of
Alpenblick Software GmbH, the demo's fictional vendor; customer details are
filled in by the signers. The outputs are committed; the demo build does not
run this script.
"""

from __future__ import annotations

import hashlib
import io
import json
import os

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import simpleSplit
from reportlab.pdfgen import canvas as pdfcanvas

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(HERE)
WIDTH, HEIGHT = A4
MARGIN = 20 * mm
ACCENT = (0x1F / 255, 0x4E / 255, 0x79 / 255)
COMPANY = "Alpenblick Software GmbH"
REGISTER = {
    "de": "Alpenblick Software GmbH · Mariahilfer Straße 123/4 · 1060 Wien · FN 512345 x · HG Wien · UID ATU 12345678",
    "en": "Alpenblick Software GmbH · Mariahilfer Straße 123/4 · 1060 Vienna · Reg. FN 512345 x · VAT ATU 12345678",
}

# Signature block: two columns, four lines each, on the last page.
BLOCK_TOP = 0.52  # fraction of the page where the block's headings sit
COLUMNS = {"customer": 20 * mm, "provider": 112 * mm}
COLUMN_WIDTH = 78 * mm
LINES = [("signature", 0.10, 14 * mm), ("full_name", 0.165, 6.5 * mm), ("text", 0.23, 6.5 * mm), ("date_signed", 0.295, 6.5 * mm)]
LABELS = {
    "de": {"signature": "Unterschrift", "full_name": "Name", "text": "Funktion", "date_signed": "Datum",
           "customer": "Für den Auftraggeber", "provider": "Für Alpenblick Software GmbH", "page": "Seite"},
    "en": {"signature": "Signature", "full_name": "Name", "text": "Title", "date_signed": "Date",
           "customer": "For the customer", "provider": "For Alpenblick Software GmbH", "page": "Page"},
}

DOCS = {
    "order-form": {
        "title": {"de": "Bestellformular Alpenblick Cloud", "en": "Order Form Alpenblick Cloud"},
        "pages": [
            [
                ("p", {"de": "Mit diesem Bestellformular bestellt der Auftraggeber die unten genannten Leistungen von Alpenblick Software GmbH. Es gilt der Rahmenvertrag über Softwareleistungen in seiner jeweils unterzeichneten Fassung; bei Widersprüchen geht dieses Bestellformular vor.",
                       "en": "With this order form the customer orders the services listed below from Alpenblick Software GmbH. The master services agreement as signed applies; where the two differ, this order form prevails."}),
                ("h", {"de": "1. Auftraggeber", "en": "1. Customer"}),
                ("kv", {"de": [("Firma", "______________________________"), ("Anschrift", "______________________________"), ("Ansprechperson", "______________________________"), ("Rechnungs-E-Mail", "______________________________")],
                        "en": [("Company", "______________________________"), ("Address", "______________________________"), ("Contact", "______________________________"), ("Billing email", "______________________________")]}),
                ("h", {"de": "2. Bestellte Leistungen", "en": "2. Services ordered"}),
                ("table", {"de": [("Leistung", "Menge", "Preis/Monat"), ("Alpenblick Cloud Business (Lizenz je Nutzer)", "120", "9.480,00 €"), ("Flottenmodul (Fahrzeuge)", "120", "2.400,00 €"), ("Kundenportal", "1", "390,00 €"), ("Einrichtung und Schulung (einmalig)", "1", "4.800,00 €")],
                           "en": [("Service", "Quantity", "Price/month"), ("Alpenblick Cloud Business (licence per user)", "120", "€9,480.00"), ("Fleet module (vehicles)", "120", "€2,400.00"), ("Customer portal", "1", "€390.00"), ("Set-up and training (one-off)", "1", "€4,800.00")]}),
                ("p", {"de": "Alle Preise zuzüglich gesetzlicher Umsatzsteuer. Die monatlichen Entgelte werden quartalsweise im Voraus in Rechnung gestellt und sind 14 Tage nach Rechnungsdatum fällig.",
                       "en": "All prices exclude VAT. Monthly fees are invoiced quarterly in advance and are due 14 days after the invoice date."}),
            ],
            [
                ("h", {"de": "3. Laufzeit und Kündigung", "en": "3. Term and termination"}),
                ("p", {"de": "Die Mindestlaufzeit beträgt 24 Monate ab Bereitstellung. Danach verlängert sich der Vertrag jeweils um zwölf Monate, sofern er nicht mit einer Frist von drei Monaten zum Laufzeitende gekündigt wird.",
                       "en": "The minimum term is 24 months from provisioning. It then renews for twelve months at a time unless terminated with three months' notice before the end of the term."}),
                ("h", {"de": "4. Service-Level", "en": "4. Service level"}),
                ("p", {"de": "Alpenblick sichert eine Verfügbarkeit von 99,5 % im Monatsmittel zu. Störungen werden werktags von 8 bis 18 Uhr innerhalb von vier Stunden bearbeitet.",
                       "en": "Alpenblick commits to 99.5% availability as a monthly average. Incidents are handled within four hours on working days between 8 am and 6 pm."}),
                ("h", {"de": "5. Unterschriften", "en": "5. Signatures"}),
                ("p", {"de": "Mit ihrer Unterschrift bestätigen die Parteien die Bestellung zu den oben genannten Bedingungen.",
                       "en": "By signing, the parties confirm the order on the terms above."}),
            ],
        ],
    },
    "msa": {
        "title": {"de": "Rahmenvertrag über Softwareleistungen", "en": "Master Services Agreement"},
        "pages": [
            [
                ("p", {"de": "zwischen dem unten unterzeichnenden Auftraggeber und Alpenblick Software GmbH, Mariahilfer Straße 123/4, 1060 Wien („Alpenblick“).",
                       "en": "between the customer signing below and Alpenblick Software GmbH, Mariahilfer Straße 123/4, 1060 Vienna (“Alpenblick”)."}),
                ("h", {"de": "§ 1 Gegenstand", "en": "1. Subject"}),
                ("p", {"de": "Dieser Rahmenvertrag regelt die Bereitstellung der Software Alpenblick Cloud als Software-as-a-Service sowie damit verbundene Leistungen. Einzelne Leistungen werden über Bestellformulare beauftragt.",
                       "en": "This agreement governs the provision of the Alpenblick Cloud software as a service and related services. Individual services are ordered through order forms."}),
                ("h", {"de": "§ 2 Leistungen von Alpenblick", "en": "2. Alpenblick's services"}),
                ("p", {"de": "Alpenblick stellt die Software über das Internet bereit, betreibt sie in Rechenzentren in der Europäischen Union und hält sie auf dem Stand der Technik. Neue Funktionen werden laufend ohne Aufpreis bereitgestellt, soweit sie keine eigenständigen Module sind.",
                       "en": "Alpenblick provides the software over the internet, runs it in data centres in the European Union and keeps it up to date. New features are released continuously at no extra charge unless they are separate modules."}),
                ("h", {"de": "§ 3 Pflichten des Auftraggebers", "en": "3. Customer obligations"}),
                ("p", {"de": "Der Auftraggeber hält Zugangsdaten geheim, benennt eine verantwortliche Ansprechperson und stellt sicher, dass die von ihm eingegebenen Daten rechtmäßig verarbeitet werden dürfen.",
                       "en": "The customer keeps credentials secret, names a responsible contact and ensures that the data it enters may lawfully be processed."}),
            ],
            [
                ("h", {"de": "§ 4 Vergütung", "en": "4. Fees"}),
                ("p", {"de": "Die Vergütung ergibt sich aus dem jeweiligen Bestellformular. Alpenblick kann die Entgelte einmal jährlich mit einer Ankündigung von drei Monaten an den Verbraucherpreisindex anpassen.",
                       "en": "Fees are set out in each order form. Alpenblick may adjust fees once a year in line with the consumer price index, with three months' notice."}),
                ("h", {"de": "§ 5 Datenschutz und Vertraulichkeit", "en": "5. Data protection and confidentiality"}),
                ("p", {"de": "Soweit Alpenblick personenbezogene Daten im Auftrag verarbeitet, schließen die Parteien einen Auftragsverarbeitungsvertrag nach Art. 28 DSGVO. Beide Parteien behandeln vertrauliche Informationen der anderen Partei vertraulich, auch über das Vertragsende hinaus.",
                       "en": "Where Alpenblick processes personal data on the customer's behalf, the parties conclude a data processing addendum under Art. 28 GDPR. Each party keeps the other's confidential information confidential, also after the agreement ends."}),
                ("h", {"de": "§ 6 Haftung", "en": "6. Liability"}),
                ("p", {"de": "Alpenblick haftet unbeschränkt für Vorsatz und grobe Fahrlässigkeit. Bei leichter Fahrlässigkeit ist die Haftung auf den vorhersehbaren, vertragstypischen Schaden und höchstens auf die Entgelte der letzten zwölf Monate begrenzt.",
                       "en": "Alpenblick is liable without limit for intent and gross negligence. For slight negligence, liability is limited to foreseeable damage typical of the contract and at most to the fees of the last twelve months."}),
            ],
            [
                ("h", {"de": "§ 7 Laufzeit", "en": "7. Term"}),
                ("p", {"de": "Der Rahmenvertrag gilt auf unbestimmte Zeit und kann mit einer Frist von drei Monaten zum Quartalsende gekündigt werden, frühestens jedoch zum Ende der Laufzeit des letzten Bestellformulars.",
                       "en": "This agreement runs for an indefinite period and may be terminated with three months' notice to the end of a quarter, but not before the term of the last order form ends."}),
                ("h", {"de": "§ 8 Schlussbestimmungen", "en": "8. Final provisions"}),
                ("p", {"de": "Es gilt österreichisches Recht unter Ausschluss des UN-Kaufrechts. Gerichtsstand ist Wien. Änderungen bedürfen der Textform.",
                       "en": "Austrian law applies, excluding the UN Convention on Contracts for the International Sale of Goods. Place of jurisdiction is Vienna. Changes must be made in text form."}),
            ],
        ],
    },
    "dpa": {
        "title": {"de": "Auftragsverarbeitungsvertrag (AVV)", "en": "Data Processing Addendum"},
        "pages": [
            [
                ("p", {"de": "nach Art. 28 der Datenschutz-Grundverordnung (DSGVO) zwischen dem unten unterzeichnenden Verantwortlichen (Auftraggeber) und Alpenblick Software GmbH als Auftragsverarbeiter.",
                       "en": "under Art. 28 of the General Data Protection Regulation (GDPR) between the controller signing below (customer) and Alpenblick Software GmbH as processor."}),
                ("h", {"de": "1. Gegenstand und Dauer", "en": "1. Subject and duration"}),
                ("p", {"de": "Alpenblick verarbeitet personenbezogene Daten ausschließlich zur Erbringung der Leistungen aus dem Rahmenvertrag und nur auf dokumentierte Weisung des Auftraggebers. Dieser Vertrag gilt für die Dauer des Rahmenvertrags.",
                       "en": "Alpenblick processes personal data only to provide the services under the master services agreement and only on the customer's documented instructions. This addendum applies for as long as the master services agreement."}),
                ("h", {"de": "2. Art der Daten und Betroffene", "en": "2. Types of data and data subjects"}),
                ("p", {"de": "Stammdaten und Kontaktdaten von Beschäftigten und Kunden des Auftraggebers, Einsatz- und Termindaten, Standortdaten von Fahrzeugen sowie Kommunikationsinhalte im Kundenportal.",
                       "en": "Master and contact data of the customer's employees and customers, scheduling and appointment data, vehicle location data and messages in the customer portal."}),
                ("h", {"de": "3. Technische und organisatorische Maßnahmen", "en": "3. Technical and organisational measures"}),
                ("p", {"de": "Verschlüsselung bei Übertragung und Speicherung, rollenbasierte Zugriffe, Protokollierung administrativer Zugriffe, tägliche Sicherungen in einem zweiten Rechenzentrum in der EU und jährliche Prüfung nach ISO/IEC 27001.",
                       "en": "Encryption in transit and at rest, role-based access, logging of administrative access, daily backups in a second EU data centre and an annual ISO/IEC 27001 audit."}),
            ],
            [
                ("h", {"de": "4. Unterauftragsverarbeiter", "en": "4. Sub-processors"}),
                ("p", {"de": "Alpenblick setzt nur die in Anlage 1 genannten Unterauftragsverarbeiter mit Sitz in der EU ein und informiert den Auftraggeber mindestens 30 Tage vor einem Wechsel; der Auftraggeber kann aus wichtigem Grund widersprechen.",
                       "en": "Alpenblick uses only the EU-based sub-processors listed in annex 1 and informs the customer at least 30 days before any change; the customer may object for good cause."}),
                ("h", {"de": "5. Rechte der Betroffenen und Meldepflichten", "en": "5. Data subject rights and notification"}),
                ("p", {"de": "Alpenblick unterstützt den Auftraggeber bei Anfragen Betroffener und meldet Verletzungen des Schutzes personenbezogener Daten unverzüglich, spätestens binnen 24 Stunden.",
                       "en": "Alpenblick supports the customer with data subject requests and reports personal data breaches without undue delay, within 24 hours at the latest."}),
                ("h", {"de": "6. Rückgabe und Löschung", "en": "6. Return and deletion"}),
                ("p", {"de": "Nach Vertragsende gibt Alpenblick die Daten nach Wahl des Auftraggebers zurück oder löscht sie binnen 30 Tagen, soweit keine gesetzliche Aufbewahrungspflicht besteht.",
                       "en": "When the agreement ends, Alpenblick returns or deletes the data within 30 days, as the customer chooses, unless the law requires it to be kept."}),
            ],
        ],
    },
}


def draw_page(c, lang, title, number, blocks, signature):
    c.setFillColorRGB(*ACCENT)
    c.rect(0, HEIGHT - 10 * mm, WIDTH, 10 * mm, fill=1, stroke=0)
    c.setFillColorRGB(1, 1, 1)
    c.setFont("Helvetica-Bold", 9)
    c.drawString(MARGIN, HEIGHT - 6.6 * mm, COMPANY)
    c.setFont("Helvetica", 8)
    c.drawRightString(WIDTH - MARGIN, HEIGHT - 6.6 * mm, title)
    c.setFillColorRGB(0.4, 0.4, 0.4)
    c.setFont("Helvetica", 7)
    c.drawString(MARGIN, 10 * mm, REGISTER[lang])
    c.drawRightString(WIDTH - MARGIN, 10 * mm, f"{LABELS[lang]['page']} {number}")

    y = HEIGHT - 26 * mm
    if number == 1:
        c.setFillColorRGB(*ACCENT)
        c.setFont("Helvetica-Bold", 18)
        c.drawString(MARGIN, y, title)
        y -= 12 * mm
    text_width = WIDTH - 2 * MARGIN
    for kind, value in blocks:
        value = value[lang]
        if kind == "h":
            y -= 3 * mm
            c.setFillColorRGB(*ACCENT)
            c.setFont("Helvetica-Bold", 11.5)
            c.drawString(MARGIN, y, value)
            y -= 6.5 * mm
        elif kind == "p":
            c.setFillColorRGB(0.12, 0.12, 0.12)
            c.setFont("Helvetica", 9.5)
            for line in simpleSplit(value, "Helvetica", 9.5, text_width):
                c.drawString(MARGIN, y, line)
                y -= 5 * mm
            y -= 2 * mm
        elif kind == "kv":
            c.setFillColorRGB(0.12, 0.12, 0.12)
            for key, item in value:
                c.setFont("Helvetica-Bold", 9.5)
                c.drawString(MARGIN, y, key)
                c.setFont("Helvetica", 9.5)
                c.drawString(MARGIN + 45 * mm, y, item)
                y -= 7 * mm
            y -= 2 * mm
        elif kind == "table":
            widths = [100 * mm, 25 * mm, text_width - 125 * mm]
            for index, row in enumerate(value):
                if index == 0:
                    c.setFillColorRGB(0.91, 0.93, 0.96)
                    c.rect(MARGIN, y - 2 * mm, text_width, 7 * mm, fill=1, stroke=0)
                c.setFillColorRGB(0.12, 0.12, 0.12)
                c.setFont("Helvetica-Bold" if index == 0 else "Helvetica", 9.2)
                x = MARGIN + 2 * mm
                for column, cell in enumerate(row):
                    if column == 0:
                        c.drawString(x, y, cell)
                    else:
                        c.drawRightString(x + widths[column] - 4 * mm, y, cell)
                    x += widths[column]
                c.setStrokeColorRGB(0.8, 0.8, 0.8)
                c.setLineWidth(0.4)
                c.line(MARGIN, y - 2.5 * mm, MARGIN + text_width, y - 2.5 * mm)
                y -= 8 * mm
            y -= 3 * mm

    boxes = {}
    if signature:
        labels = LABELS[lang]
        top = HEIGHT * (1 - BLOCK_TOP)
        for column, left in COLUMNS.items():
            c.setFillColorRGB(*ACCENT)
            c.setFont("Helvetica-Bold", 10)
            c.drawString(left, top, labels[column])
            column_boxes = {}
            for kind, offset, height in LINES:
                line_y = top - offset * HEIGHT
                c.setStrokeColorRGB(0.35, 0.35, 0.35)
                c.setLineWidth(0.6)
                c.line(left, line_y, left + COLUMN_WIDTH, line_y)
                c.setFillColorRGB(0.4, 0.4, 0.4)
                c.setFont("Helvetica", 7.5)
                c.drawString(left, line_y - 3.6 * mm, labels[kind])
                width = COLUMN_WIDTH * (0.85 if kind == "signature" else 0.9 if kind != "date_signed" else 0.55)
                column_boxes[kind] = {
                    "xPct": round(left / WIDTH, 4),
                    "yPct": round((HEIGHT - line_y - height - 0.6 * mm) / HEIGHT, 4),
                    "widthPct": round(width / WIDTH, 4),
                    "heightPct": round(height / HEIGHT, 4),
                }
            boxes[column] = column_boxes
    return boxes


def build(key, spec, lang):
    buffer = io.BytesIO()
    title = spec["title"][lang]
    c = pdfcanvas.Canvas(buffer, pagesize=A4, invariant=1)
    c.setTitle(title)
    c.setAuthor(COMPANY)
    c.setCreator(COMPANY)
    pages = spec["pages"]
    boxes = {}
    for index, blocks in enumerate(pages):
        last = index == len(pages) - 1
        found = draw_page(c, lang, title, index + 1, blocks, last)
        if found:
            boxes = found
        c.showPage()
    c.save()
    data = buffer.getvalue()
    return data, {
        "pageCount": len(pages),
        "sha256": hashlib.sha256(data).hexdigest(),
        "signaturePage": len(pages) - 1,
        "boxes": boxes,
        "title": title,
    }


def main():
    manifest = {}
    for key, spec in DOCS.items():
        for lang in ("de", "en"):
            data, info = build(key, spec, lang)
            name = f"{key}.{lang}.pdf"
            with open(os.path.join(OUT, name), "wb") as handle:
                handle.write(data)
            manifest[f"{key}.{lang}"] = info
            print(name, len(data), info["pageCount"])
    with open(os.path.join(OUT, "manifest.json"), "w") as handle:
        json.dump(manifest, handle, indent=2, ensure_ascii=False)
        handle.write("\n")


if __name__ == "__main__":
    main()
