"""Content of the generated sample files, in German and English.

Blocks: ("h1", text) ("h2", text) ("p", text) ("small", text)
("bullets", [..]) ("numbered", [..]) ("kv", [(k, v)]) ("table", {...})
("address", (left_lines, right_lines)) ("signature", [..]) ("pagebreak",)
Every text is either a string or {"de": ..., "en": ...}.
"""


def t(de, en):
    return {"de": de, "en": en}


LETTER_FROM = t(
    ["Alpenblick Software GmbH", "Mariahilfer Straße 123/4", "1060 Wien", "Österreich"],
    ["Alpenblick Software GmbH", "Mariahilfer Straße 123/4", "1060 Vienna", "Austria"],
)


def money(value, lang):
    text = f"{value:,.2f}"
    if lang == "de":
        return text.replace(",", "X").replace(".", ",").replace("X", ".") + " €"
    return "€" + text


def m(value):
    return {"de": money(value, "de"), "en": money(value, "en")}


def invoice(number, date, to_lines, items, vat_rate, reverse_charge=False, intro=None, payment=None):
    net = sum(qty * price for _, qty, price in items)
    vat = 0 if reverse_charge else round(net * vat_rate, 2)
    rows = []
    for index, (label, qty, price) in enumerate(items, start=1):
        rows.append([str(index), label, str(qty), m(price), m(qty * price)])
    rows.append(["", t("Summe netto", "Net total"), "", "", m(net)])
    if reverse_charge:
        rows.append(["", t("Umsatzsteuer – Steuerschuld geht auf den Leistungsempfänger über", "VAT – reverse charge, tax liability passes to the recipient"), "", "", m(0)])
    else:
        rows.append(["", t(f"zzgl. {int(vat_rate * 100)} % USt.", f"plus {int(vat_rate * 100)}% VAT"), "", "", m(vat)])
    rows.append(["", t("Gesamtbetrag", "Total"), "", "", m(net + vat)])
    blocks = [
        ("address", (to_lines, t(
            [f"Rechnungsnummer: {number}", f"Rechnungsdatum: {date['de']}", "Kundennummer: K-10482"],
            [f"Invoice number: {number}", f"Invoice date: {date['en']}", "Customer number: K-10482"],
        ))),
    ]
    if intro:
        blocks.append(("p", intro))
    blocks.append(("table", {
        "columns": t(["Pos.", "Leistung", "Menge", "Einzelpreis", "Betrag"], ["No.", "Service", "Qty", "Unit price", "Amount"]),
        "rows": rows,
        "widths": [12, 92, 16, 26, 28],
        "right": [2, 3, 4],
        "bold_rows": [-1],
    }))
    blocks.append(("p", payment or t(
        "Zahlbar innerhalb von 14 Tagen ohne Abzug auf IBAN AT12 3456 0000 1234 5678 (BIC ABCDATWW). Bitte geben Sie die Rechnungsnummer als Verwendungszweck an.",
        "Payable within 14 days without deduction to IBAN AT12 3456 0000 1234 5678 (BIC ABCDATWW). Please quote the invoice number as reference.",
    )))
    return blocks


PDF = {
    "agb-2027": {
        "title": t("Allgemeine Geschäftsbedingungen 2027", "General Terms and Conditions 2027"),
        "subtitle": t("für die Nutzung von Alpenblick Cloud · gültig ab 1. Jänner 2027", "for the use of Alpenblick Cloud · valid from 1 January 2027"),
        "blocks": [
            ("h1", t("§ 1 Geltungsbereich", "§ 1 Scope")),
            ("p", t(
                "Diese Allgemeinen Geschäftsbedingungen (AGB) gelten für alle Verträge zwischen der Alpenblick Software GmbH, Mariahilfer Straße 123/4, 1060 Wien (im Folgenden „Alpenblick“), und ihren Kundinnen und Kunden über die Nutzung der Software-as-a-Service-Lösung „Alpenblick Cloud“ einschließlich der mobilen Techniker-App und des Kundenportals. Abweichende Bedingungen der Kundin oder des Kunden gelten nur, wenn Alpenblick ihnen ausdrücklich schriftlich zustimmt.",
                "These General Terms and Conditions (GTC) apply to all contracts between Alpenblick Software GmbH, Mariahilfer Straße 123/4, 1060 Vienna (“Alpenblick”), and its customers for the use of the software-as-a-service solution “Alpenblick Cloud”, including the mobile technician app and the customer portal. Deviating terms of the customer only apply if Alpenblick expressly agrees to them in writing.")),
            ("p", t(
                "Die AGB richten sich ausschließlich an Unternehmer im Sinne des § 1 UGB bzw. § 14 BGB. Verbraucherinnen und Verbraucher sind vom Vertragsschluss ausgeschlossen.",
                "The GTC are aimed exclusively at businesses within the meaning of § 1 UGB (Austrian Commercial Code) and § 14 BGB (German Civil Code). Consumers are excluded from concluding contracts.")),
            ("h1", t("§ 2 Vertragsgegenstand und Leistungsumfang", "§ 2 Subject matter and scope of services")),
            ("p", t(
                "Alpenblick stellt der Kundin bzw. dem Kunden die Software über das Internet zur Nutzung bereit. Der konkrete Leistungsumfang ergibt sich aus dem gewählten Paket (Starter, Business oder Enterprise) und der jeweils aktuellen Leistungsbeschreibung.",
                "Alpenblick provides the software to the customer for use over the internet. The specific scope of services follows from the chosen plan (Starter, Business or Enterprise) and the current service description.")),
            ("table", {
                "columns": t(["Paket", "Preis pro Nutzer/Monat", "Verfügbarkeit", "Support"], ["Plan", "Price per user/month", "Availability", "Support"]),
                "rows": [
                    ["Starter", m(29), "99,5 %", t("E-Mail, Werktage 9–17 Uhr", "Email, weekdays 9am–5pm")],
                    ["Business", m(79), "99,8 %", t("E-Mail und Telefon, Reaktion < 4 h", "Email and phone, response < 4 h")],
                    ["Enterprise", t("auf Anfrage", "on request"), "99,9 %", t("24/7-Rufbereitschaft für Prio-1-Störungen", "24/7 on-call for priority-1 incidents")],
                ],
                "widths": [30, 44, 30, 70],
            }),
            ("h1", t("§ 3 Vertragsschluss und Laufzeit", "§ 3 Conclusion of contract and term")),
            ("bullets", t(
                ["Der Vertrag kommt mit der Annahme eines Angebots durch die Kundin bzw. den Kunden oder mit der Freischaltung des Zugangs zustande.",
                 "Die Mindestlaufzeit beträgt 12 Monate; sie verlängert sich jeweils um weitere 12 Monate, sofern nicht mit einer Frist von drei Monaten zum Laufzeitende gekündigt wird.",
                 "Das Recht zur außerordentlichen Kündigung aus wichtigem Grund bleibt unberührt."],
                ["The contract is concluded when the customer accepts an offer or when access is activated.",
                 "The minimum term is 12 months; it renews for further 12 months unless terminated with three months’ notice before the end of the term.",
                 "The right to terminate for good cause remains unaffected."])),
            ("h1", t("§ 4 Preise und Zahlung", "§ 4 Prices and payment")),
            ("p", t(
                "Alle Preise verstehen sich zuzüglich der gesetzlichen Umsatzsteuer. Die Nutzungsentgelte werden jährlich im Voraus in Rechnung gestellt und sind binnen 14 Tagen ab Rechnungsdatum ohne Abzug fällig. Alpenblick ist berechtigt, die Preise einmal jährlich entsprechend dem Verbraucherpreisindex (VPI 2020) anzupassen; die Anpassung wird mindestens zwei Monate vorher angekündigt.",
                "All prices are exclusive of statutory VAT. Usage fees are invoiced annually in advance and are due within 14 days of the invoice date without deduction. Alpenblick may adjust prices once a year in line with the consumer price index (CPI 2020); adjustments are announced at least two months in advance.")),
            ("h1", t("§ 5 Verfügbarkeit und Wartung", "§ 5 Availability and maintenance")),
            ("p", t(
                "Die Verfügbarkeit wird im Monatsmittel gemessen. Geplante Wartungsfenster (Dienstag 22:00 bis 24:00 Uhr MEZ) werden mindestens fünf Werktage im Voraus angekündigt und nicht auf die Verfügbarkeit angerechnet.",
                "Availability is measured as a monthly average. Planned maintenance windows (Tuesday 10pm to midnight CET) are announced at least five working days in advance and do not count against availability.")),
            ("h1", t("§ 6 Datenschutz und Datensicherheit", "§ 6 Data protection and data security")),
            ("p", t(
                "Alpenblick verarbeitet personenbezogene Daten ausschließlich im Auftrag der Kundin bzw. des Kunden auf Grundlage eines Auftragsverarbeitungsvertrags gemäß Art. 28 DSGVO. Die Daten werden in zertifizierten Rechenzentren in Deutschland (Rechenzentrum Süd GmbH, Nürnberg) gespeichert. Alpenblick betreibt ein Informationssicherheits-Managementsystem nach ISO/IEC 27001.",
                "Alpenblick processes personal data solely on behalf of the customer on the basis of a data processing agreement under Art. 28 GDPR. Data is stored in certified data centres in Germany (Rechenzentrum Süd GmbH, Nuremberg). Alpenblick operates an information security management system according to ISO/IEC 27001.")),
            ("h1", t("§ 7 Haftung", "§ 7 Liability")),
            ("p", t(
                "Alpenblick haftet unbeschränkt für Vorsatz und grobe Fahrlässigkeit. Bei leichter Fahrlässigkeit haftet Alpenblick nur bei Verletzung wesentlicher Vertragspflichten und begrenzt auf den vertragstypischen, vorhersehbaren Schaden, höchstens jedoch auf die Entgelte der letzten zwölf Monate.",
                "Alpenblick is liable without limitation for intent and gross negligence. For slight negligence Alpenblick is only liable for breaches of essential contractual obligations, limited to typical, foreseeable damage and at most to the fees of the last twelve months.")),
            ("h1", t("§ 8 Schlussbestimmungen", "§ 8 Final provisions")),
            ("p", t(
                "Es gilt österreichisches Recht unter Ausschluss des UN-Kaufrechts. Gerichtsstand ist Wien, Innere Stadt. Sollte eine Bestimmung unwirksam sein, bleibt die Wirksamkeit der übrigen Bestimmungen unberührt.",
                "Austrian law applies, excluding the UN Convention on Contracts for the International Sale of Goods. Place of jurisdiction is Vienna, Inner City. Should a provision be invalid, the validity of the remaining provisions remains unaffected.")),
            ("small", t("Stand: November 2026 · Version 2027.1", "Version: November 2026 · 2027.1")),
        ],
    },
    "angebot-donautal-pdf": {
        "title": t("Angebot AB-2026-0412 – Flottenmodul", "Proposal AB-2026-0412 – Fleet module"),
        "subtitle": t("für die Donautal Logistik AG, Regensburg · Version 3", "for Donautal Logistik AG, Regensburg · version 3"),
        "blocks": [
            ("address", (
                ["Donautal Logistik AG", "Herrn Markus Ebner", t("Leiter Fuhrpark", "Head of Fleet"), "Hafenstraße 18", "93055 Regensburg", t("Deutschland", "Germany")],
                t(["Angebotsnummer: AB-2026-0412", "Ansprechpartnerin: Sophie Wagner", "Telefon: +49 89 555 0103", "Gültig bis: 31.12.2026"],
                  ["Proposal number: AB-2026-0412", "Contact: Sophie Wagner", "Phone: +49 89 555 0103", "Valid until: 31 Dec 2026"]),
            )),
            ("p", t(
                "Sehr geehrter Herr Ebner, vielen Dank für die konstruktiven Gespräche in Regensburg. Gerne unterbreiten wir Ihnen unser Angebot für die Einführung des Flottenmoduls von Alpenblick Cloud für 120 Fahrerinnen und Fahrer sowie das Disponententeam.",
                "Dear Mr Ebner, thank you for the constructive meetings in Regensburg. We are pleased to submit our proposal for introducing the Alpenblick Cloud fleet module for 120 drivers and your dispatch team.")),
            ("h1", t("Leistungsumfang", "Scope")),
            ("bullets", t(
                ["Tourenplanung und Disposition mit Live-Ortung (Telematik-Schnittstelle zu Ihrem bestehenden Anbieter)",
                 "Digitale Fahrzeugprüfung nach UVV inklusive Mängelmeldung per App",
                 "Wartungsplanung für 86 Fahrzeuge mit Erinnerungen an HU/AU und Tachoprüfung",
                 "Kundenportal für Ihre Auftraggeber mit Sendungsstatus",
                 "Einführung in drei Phasen über 10 Wochen inklusive Schulung vor Ort"],
                ["Route planning and dispatch with live tracking (telematics interface to your existing provider)",
                 "Digital vehicle inspection including defect reports via the app",
                 "Maintenance planning for 86 vehicles with reminders for statutory inspections and tachograph checks",
                 "Customer portal for your clients with shipment status",
                 "Rollout in three phases over 10 weeks including on-site training"])),
            ("h1", t("Preise", "Pricing")),
            ("table", {
                "columns": t(["Position", "Menge", "Einzelpreis", "Summe p. a."], ["Item", "Qty", "Unit price", "Total p.a."]),
                "rows": [
                    [t("Alpenblick Cloud Business inkl. Flottenmodul (pro Nutzer/Monat)", "Alpenblick Cloud Business incl. fleet module (per user/month)"), "120", m(79), m(113760)],
                    [t("Mengenrabatt 12 % bei 36 Monaten Laufzeit", "Volume discount 12% with a 36-month term"), "", "", m(-13651.20)],
                    [t("Einführung und Schulung (einmalig)", "Rollout and training (one-off)"), "1", m(14800), m(14800)],
                    [t("Telematik-Schnittstelle (einmalig)", "Telematics interface (one-off)"), "1", m(6400), m(6400)],
                    [t("Summe erstes Vertragsjahr netto", "Total first contract year, net"), "", "", m(121308.80)],
                ],
                "widths": [92, 16, 30, 36], "right": [1, 2, 3], "bold_rows": [-1],
            }),
            ("p", t(
                "Alle Preise zuzüglich gesetzlicher Umsatzsteuer. Es gelten unsere AGB 2027. Optional bieten wir eine 24/7-Rufbereitschaft für Prio-1-Störungen mit einer Reaktionszeit von 4 Stunden für 1.450 € pro Monat an.",
                "All prices plus statutory VAT. Our GTC 2027 apply. Optionally we offer 24/7 on-call for priority-1 incidents with a response time of 4 hours at €1,450 per month.")),
            ("p", t("Mit freundlichen Grüßen aus München", "Kind regards from Munich")),
            ("signature", [t("Sophie Wagner, Leitung Vertrieb DACH", "Sophie Wagner, Head of Sales DACH"), t("Lena Hofer, Geschäftsführerin", "Lena Hofer, Managing Director")]),
        ],
    },
    "gesellschaftervertrag": {
        "title": t("Gesellschaftsvertrag der Alpenblick Software GmbH", "Articles of Association of Alpenblick Software GmbH"),
        "subtitle": t("in der Fassung vom 14. März 2025 (Auszug)", "as amended on 14 March 2025 (excerpt)"),
        "blocks": [
            ("h1", t("§ 1 Firma und Sitz", "§ 1 Name and registered office")),
            ("p", t("Die Firma der Gesellschaft lautet Alpenblick Software GmbH. Sitz der Gesellschaft ist Wien.", "The company’s name is Alpenblick Software GmbH. The registered office is in Vienna.")),
            ("h1", t("§ 2 Gegenstand des Unternehmens", "§ 2 Object of the company")),
            ("p", t("Gegenstand des Unternehmens ist die Entwicklung, der Vertrieb und der Betrieb von Software und Cloud-Diensten für Einsatzplanung, Wartung und Kundenkommunikation sowie damit verbundene Beratungsleistungen.", "The object of the company is the development, sale and operation of software and cloud services for field scheduling, maintenance and customer communication, and related consulting services.")),
            ("h1", t("§ 3 Stammkapital und Gesellschafter", "§ 3 Share capital and shareholders")),
            ("table", {
                "columns": t(["Gesellschafter", "Stammeinlage", "Anteil"], ["Shareholder", "Capital contribution", "Share"]),
                "rows": [
                    ["Lena Hofer", m(18000), "51,4 %"],
                    ["Maximilian Gruber", m(10000), "28,6 %"],
                    [t("Alpine Ventures Fonds II (fiktiv)", "Alpine Ventures Fund II (fictional)"), m(5000), "14,3 %"],
                    [t("Mitarbeitendenbeteiligung (Treuhand)", "Employee participation (trust)"), m(2000), "5,7 %"],
                    [t("Summe", "Total"), m(35000), "100 %"],
                ],
                "widths": [90, 44, 40], "right": [1, 2], "bold_rows": [-1],
            }),
            ("h1", t("§ 4 Geschäftsführung und Vertretung", "§ 4 Management and representation")),
            ("p", t("Die Gesellschaft hat einen oder mehrere Geschäftsführer. Sind mehrere Geschäftsführer bestellt, wird die Gesellschaft durch zwei Geschäftsführer gemeinsam oder durch einen Geschäftsführer gemeinsam mit einem Prokuristen vertreten.", "The company has one or more managing directors. If several are appointed, the company is represented by two managing directors jointly or by one managing director together with an authorised officer.")),
            ("h1", t("§ 5 Zustimmungspflichtige Geschäfte", "§ 5 Transactions requiring approval")),
            ("bullets", t(
                ["Erwerb und Veräußerung von Beteiligungen", "Aufnahme von Krediten über 250.000 €", "Abschluss von Verträgen mit einer Laufzeit von mehr als drei Jahren und einem Volumen über 500.000 €", "Bestellung von Prokuristen"],
                ["Acquisition and sale of shareholdings", "Loans above €250,000", "Contracts with a term over three years and a volume above €500,000", "Appointment of authorised officers"])),
            ("small", t("Beglaubigte Abschrift liegt im Original bei Notar Dr. Fischer, Wien (fiktiv).", "The certified copy is held by notary Dr Fischer, Vienna (fictional).")),
        ],
    },
    "angebot-steinbauer": {
        "title": t("Upgrade-Angebot Business", "Upgrade proposal Business"),
        "subtitle": t("für die Bäckerei Steinbauer GmbH, Linz", "for Bäckerei Steinbauer GmbH, Linz"),
        "blocks": [
            ("address", (["Bäckerei Steinbauer GmbH", t("Frau Monika Steinbauer", "Ms Monika Steinbauer"), "Landstraße 41", "4020 Linz"],
                         t(["Angebot AB-2026-0398", "Ansprechpartner: Jonas Berger", "Gültig bis: 15.12.2026"], ["Proposal AB-2026-0398", "Contact: Jonas Berger", "Valid until: 15 Dec 2026"]))),
            ("p", t("Liebe Frau Steinbauer, mit dem Wechsel von Starter auf Business erhalten Ihre 10 Filialen die Wartungsplanung für Öfen und Kühlanlagen sowie das Kundenportal für Großkunden.", "Dear Ms Steinbauer, by moving from Starter to Business your 10 branches gain maintenance planning for ovens and cooling units plus the customer portal for wholesale clients.")),
            ("table", {
                "columns": t(["Leistung", "Nutzer", "Preis/Monat", "Summe p. a."], ["Service", "Users", "Price/month", "Total p.a."]),
                "rows": [["Alpenblick Cloud Business", "10", m(79), m(9480)], [t("Anrechnung Restlaufzeit Starter", "Credit for remaining Starter term"), "", "", m(-1160)], [t("Summe", "Total"), "", "", m(8320)]],
                "widths": [80, 24, 34, 36], "right": [1, 2, 3], "bold_rows": [-1],
            }),
            ("p", t("Der Wechsel ist jederzeit zum Monatsersten möglich; Ihre Daten bleiben vollständig erhalten.", "You can switch on the first of any month; all your data is kept.")),
            ("signature", [t("Jonas Berger, Customer Success", "Jonas Berger, Customer Success")]),
        ],
    },
    "feldkirch-ausschreibung": {
        "title": t("Ausschreibung: Digitale Instandhaltungs- und Einsatzplanung", "Tender: digital maintenance and field scheduling"),
        "subtitle": t("Stadtwerke Feldkirch · Verfahren im Unterschwellenbereich · GZ SWF-2026-114", "Stadtwerke Feldkirch · below-threshold procedure · ref. SWF-2026-114"),
        "letterhead": "Stadtwerke Feldkirch",
        "blocks": [
            ("h1", t("1. Gegenstand der Ausschreibung", "1. Subject of the tender")),
            ("p", t("Die Stadtwerke Feldkirch beabsichtigen die Beschaffung einer cloudbasierten Lösung für Instandhaltung, Einsatzplanung und Störungsmanagement in den Sparten Strom, Wasser und Fernwärme für rund 140 Anwenderinnen und Anwender.", "Stadtwerke Feldkirch intends to procure a cloud solution for maintenance, field scheduling and incident management in its electricity, water and district heating divisions for about 140 users.")),
            ("h1", t("2. Termine", "2. Dates")),
            ("table", {
                "columns": t(["Schritt", "Termin"], ["Step", "Date"]),
                "rows": [[t("Ende der Bieterfragen", "End of bidder questions"), "05.12.2026"], [t("Angebotsabgabe", "Bid submission"), "18.12.2026, 12:00"], [t("Präsentationen", "Presentations"), "KW 3/2027"], [t("Zuschlag (geplant)", "Award (planned)"), "Februar 2027"]],
                "widths": [110, 64],
            }),
            ("h1", t("3. Zuschlagskriterien", "3. Award criteria")),
            ("table", {
                "columns": t(["Kriterium", "Gewichtung"], ["Criterion", "Weight"]),
                "rows": [[t("Preis (Gesamtkosten 5 Jahre)", "Price (total cost over 5 years)"), "40 %"], [t("Fachliche Eignung und Funktionsumfang", "Functional fit"), "30 %"], [t("Datenschutz, Hosting in der EU, ISO 27001", "Data protection, EU hosting, ISO 27001"), "20 %"], [t("Referenzen von Versorgern", "References from utilities"), "10 %"]],
                "widths": [130, 44], "right": [1],
            }),
            ("h1", t("4. Mindestanforderungen", "4. Minimum requirements")),
            ("bullets", t(
                ["Hosting ausschließlich in Rechenzentren innerhalb der EU", "Offline-Fähigkeit der mobilen App für Einsätze ohne Netzabdeckung", "Schnittstelle zu SAP PM (bestehend)", "Barrierefreie Bedienoberflächen nach EN 301 549", "Nachweis der Umsetzung der NIS2-Anforderungen"],
                ["Hosting exclusively in data centres within the EU", "Offline capability of the mobile app for jobs without network coverage", "Interface to SAP PM (existing)", "Accessible user interfaces according to EN 301 549", "Evidence of NIS2 compliance"])),
            ("small", t("Rückfragen ausschließlich schriftlich an die Vergabestelle, Frau Sabine Moosbrugger, vergabe@stadtwerke-feldkirch.example.", "Questions in writing only to the tender office, Ms Sabine Moosbrugger, vergabe@stadtwerke-feldkirch.example.")),
        ],
    },
    "rahmenvertrag-kaltenbach": {
        "title": t("Rahmenvertrag über SaaS-Leistungen", "Framework agreement for SaaS services"),
        "subtitle": t("zwischen der Brauerei Kaltenbach KG, Salzburg, und der Alpenblick Software GmbH, Wien – unterzeichnet", "between Brauerei Kaltenbach KG, Salzburg, and Alpenblick Software GmbH, Vienna – signed"),
        "blocks": [
            ("h1", t("1. Vertragsgegenstand", "1. Subject")),
            ("p", t("Alpenblick stellt der Brauerei Kaltenbach KG Alpenblick Cloud Business für 45 Nutzerinnen und Nutzer zur Verfügung, insbesondere für die Wartung der Abfüllanlagen und die Disposition des Getränkeservice in der Gastronomie.", "Alpenblick provides Brauerei Kaltenbach KG with Alpenblick Cloud Business for 45 users, in particular for maintaining bottling lines and dispatching the beverage service for restaurants.")),
            ("h1", t("2. Entgelt", "2. Fees")),
            ("kv", t(
                [("Lizenzen", "45 × 79 € pro Monat"), ("Jahresentgelt", "42.660 € netto"), ("Abrechnung", "jährlich im Voraus"), ("Laufzeit", "01.10.2026 bis 30.09.2028")],
                [("Licences", "45 × €79 per month"), ("Annual fee", "€42,660 net"), ("Billing", "annually in advance"), ("Term", "1 Oct 2026 to 30 Sep 2028")])),
            ("h1", t("3. Service Level", "3. Service level")),
            ("p", t("Verfügbarkeit 99,8 % im Monatsmittel; Reaktionszeit bei Prio-1-Störungen 4 Stunden während der Servicezeiten Montag bis Samstag 6–20 Uhr.", "Availability 99.8% monthly average; response time for priority-1 incidents 4 hours during service hours Monday to Saturday 6am–8pm.")),
            ("signature", [t("Salzburg, 22.09.2026 – Georg Kaltenbach", "Salzburg, 22 Sep 2026 – Georg Kaltenbach"), t("Wien, 24.09.2026 – Lena Hofer", "Vienna, 24 Sep 2026 – Lena Hofer")]),
        ],
    },
    "bfsg-checkliste": {
        "title": t("Checkliste Barrierefreiheit (BFSG) – Kundenportal", "Accessibility checklist (BFSG) – customer portal"),
        "subtitle": t("Stand Prüfung: November 2026 · Grundlage WCAG 2.1 AA / EN 301 549", "Review status: November 2026 · based on WCAG 2.1 AA / EN 301 549"),
        "blocks": [
            ("table", {
                "columns": t(["Kriterium", "Status", "Verantwortlich", "Bemerkung"], ["Criterion", "Status", "Owner", "Note"]),
                "rows": [
                    [t("Kontraste ≥ 4,5:1 für Text", "Contrast ≥ 4.5:1 for text"), t("erfüllt", "met"), "Elif Yılmaz", t("neue Farbpalette 2027", "new 2027 palette")],
                    [t("Bedienung ohne Maus", "Keyboard-only operation"), t("teilweise", "partial"), "David Novak", t("Kalender-Widget offen", "calendar widget open")],
                    [t("Alternativtexte für Bilder", "Alt text for images"), t("erfüllt", "met"), "Katharina Huber", ""],
                    [t("Fehlermeldungen in Formularen", "Form error messages"), t("offen", "open"), "Lukas Mayer", t("Release 4.3", "release 4.3")],
                    [t("Screenreader-Test (NVDA, VoiceOver)", "Screen reader test (NVDA, VoiceOver)"), t("geplant", "planned"), t("externe Prüfstelle", "external auditor"), "KW 2/2027"],
                    [t("Erklärung zur Barrierefreiheit", "Accessibility statement"), t("Entwurf", "draft"), "Lena Hofer", ""],
                ],
                "widths": [58, 22, 38, 56],
            }),
            ("p", t("Das Barrierefreiheitsstärkungsgesetz (BFSG) gilt seit 28. Juni 2025 für Dienstleistungen im elektronischen Geschäftsverkehr. Ziel ist die vollständige Konformität vor dem Relaunch des Kundenportals.", "Germany’s Accessibility Strengthening Act (BFSG) has applied to e-commerce services since 28 June 2025. The goal is full conformance before the customer portal relaunch.")),
        ],
    },
    "sla-uebersicht": {
        "title": t("SLA-Übersicht 2027", "SLA overview 2027"),
        "subtitle": t("Service Levels nach Paket und Priorität", "Service levels by plan and priority"),
        "blocks": [
            ("table", {
                "columns": t(["Priorität", "Beschreibung", "Reaktion Business", "Reaktion Enterprise", "Lösungsziel"], ["Priority", "Description", "Response Business", "Response Enterprise", "Resolution target"]),
                "rows": [
                    ["P1", t("Totalausfall, keine Einsätze möglich", "Full outage, no jobs possible"), "4 h", "1 h (24/7)", "8 h"],
                    ["P2", t("Wesentliche Funktion gestört", "Major function impaired"), "8 h", "4 h", t("2 Werktage", "2 working days")],
                    ["P3", t("Einzelne Funktion eingeschränkt", "Single function limited"), t("1 Werktag", "1 working day"), "8 h", t("nächstes Release", "next release")],
                    ["P4", t("Frage oder Verbesserungswunsch", "Question or improvement"), t("2 Werktage", "2 working days"), t("1 Werktag", "1 working day"), "—"],
                ],
                "widths": [18, 58, 30, 34, 34],
            }),
            ("h1", t("Eskalation", "Escalation")),
            ("numbered", t(["Support-Team (Tobias Schmid, Graz)", "Customer Success (Jonas Berger)", "CTO (Maximilian Gruber)", "Geschäftsführung (Lena Hofer)"],
                           ["Support team (Tobias Schmid, Graz)", "Customer Success (Jonas Berger)", "CTO (Maximilian Gruber)", "Management (Lena Hofer)"])),
        ],
    },
    "liquiditaet-q1": {
        "title": t("Liquiditätsvorschau Q1 2027", "Cash flow forecast Q1 2027"),
        "subtitle": t("Erstellt von Anna Steiner · Szenario Basis", "Prepared by Anna Steiner · base scenario"),
        "blocks": [
            ("table", {
                "columns": t(["Position (T€)", "Jänner", "Februar", "März"], ["Item (k€)", "January", "February", "March"]),
                "rows": [
                    [t("Anfangsbestand", "Opening balance"), "1.284", "1.402", "1.316"],
                    [t("Einzahlungen Lizenzen", "Licence receipts"), "612", "318", "455"],
                    [t("Einzahlungen Projekte", "Project receipts"), "74", "92", "118"],
                    [t("Personalkosten", "Personnel costs"), "-402", "-405", "-418"],
                    [t("Hosting (RZ Süd)", "Hosting (RZ Süd)"), "-38", "-38", "-41"],
                    [t("Miete Wien, München, Berlin", "Rent Vienna, Munich, Berlin"), "-46", "-46", "-46"],
                    [t("Marketing und Messen", "Marketing and trade fairs"), "-28", "-31", "-64"],
                    [t("Steuern und Abgaben", "Taxes and levies"), "-54", "-11", "-87"],
                    [t("Endbestand", "Closing balance"), "1.402", "1.316", "1.233"],
                ],
                "widths": [70, 34, 34, 36], "right": [1, 2, 3], "bold_rows": [-1],
            }),
            ("p", t("Die Mindestliquidität von 800 T€ wird in allen Monaten eingehalten. Die Messe im März (Eckstand) ist bereits berücksichtigt.", "The minimum cash level of €800k is maintained in every month. The March trade fair (corner booth) is already included.")),
        ],
    },
    "rechnung-rz-sued": {
        "title": t("Rechnung RZS-2026-11-0847", "Invoice RZS-2026-11-0847"),
        "letterhead": "Rechenzentrum Süd GmbH · Nürnberg",
        "blocks": invoice("RZS-2026-11-0847", t("30.11.2026", "30 Nov 2026"),
                          ["Alpenblick Software GmbH", t("Buchhaltung", "Accounting"), "Mariahilfer Straße 123/4", "1060 Wien", t("Österreich", "Austria")],
                          [(t("Private Cloud Cluster (12 vCPU-Knoten), November", "Private cloud cluster (12 vCPU nodes), November"), 12, 1840.00),
                           (t("Objektspeicher 48 TB, geo-redundant", "Object storage 48 TB, geo-redundant"), 48, 21.50),
                           (t("Managed Backup inkl. Wiederherstellungstest", "Managed backup incl. restore test"), 1, 1290.00),
                           (t("Rufbereitschaft 24/7", "On-call 24/7"), 1, 950.00)],
                          0.19, reverse_charge=True),
    },
    "honorarnote-moser": {
        "title": t("Honorarnote 2026/0311", "Fee note 2026/0311"),
        "letterhead": "Moser Steuerberatung · Wien",
        "blocks": invoice("2026/0311", t("15.10.2026", "15 Oct 2026"),
                          ["Alpenblick Software GmbH", "z. H. Anna Steiner", "Mariahilfer Straße 123/4", "1060 Wien"],
                          [(t("Laufende Buchhaltung Q3 2026", "Ongoing bookkeeping Q3 2026"), 1, 4200.00),
                           (t("Lohnverrechnung Q3 (38 Dienstnehmer)", "Payroll Q3 (38 employees)"), 3, 820.00),
                           (t("Beratung Forschungsprämie 2026", "Advice on research premium 2026"), 6, 180.00)],
                          0.20,
                          intro=t("Für unsere Leistungen im dritten Quartal 2026 erlauben wir uns, wie folgt abzurechnen:", "For our services in the third quarter of 2026 we invoice as follows:")),
    },
    "ausgangsrechnung-kaltenbach": {
        "title": t("Rechnung AR-2026-1187", "Invoice AR-2026-1187"),
        "blocks": invoice("AR-2026-1187", t("01.10.2026", "1 Oct 2026"),
                          ["Brauerei Kaltenbach KG", t("Buchhaltung – Frau Theresa Aigner", "Accounting – Ms Theresa Aigner"), "Brauhausgasse 7", "5020 Salzburg"],
                          [(t("Alpenblick Cloud Business, 45 Nutzer, 01.10.2026–30.09.2027", "Alpenblick Cloud Business, 45 users, 1 Oct 2026–30 Sep 2027"), 1, 42660.00),
                           (t("Schulung Disponenten (vor Ort, 1 Tag)", "Dispatcher training (on site, 1 day)"), 1, 1350.00)],
                          0.20),
    },
    "betriebsvereinbarung": {
        "title": t("Betriebsvereinbarung Homeoffice und mobiles Arbeiten", "Works agreement on remote and mobile work"),
        "subtitle": t("zwischen der Geschäftsführung und dem Betriebsrat der Alpenblick Software GmbH", "between management and the works council of Alpenblick Software GmbH"),
        "blocks": [
            ("h1", t("1. Geltungsbereich", "1. Scope")),
            ("p", t("Diese Vereinbarung gilt für alle Mitarbeitenden an den Standorten Wien, München und Berlin sowie für Remote-Mitarbeitende.", "This agreement applies to all employees at the Vienna, Munich and Berlin sites and to remote employees.")),
            ("h1", t("2. Umfang", "2. Extent")),
            ("bullets", t(["Bis zu drei Tage pro Woche Homeoffice nach Abstimmung im Team", "Kernarbeitszeit 10–15 Uhr", "Ein gemeinsamer Teamtag pro Woche im Büro"], ["Up to three remote days per week as agreed within the team", "Core hours 10am–3pm", "One shared team day per week in the office"])),
            ("h1", t("3. Ausstattung und Kosten", "3. Equipment and costs")),
            ("p", t("Alpenblick stellt Laptop, Monitor und Headset bereit und zahlt eine Homeoffice-Pauschale von 3 € pro Homeoffice-Tag (max. 300 € jährlich).", "Alpenblick provides laptop, monitor and headset and pays a remote allowance of €3 per remote day (max. €300 per year).")),
            ("signature", [t("Lena Hofer, Geschäftsführung", "Lena Hofer, management"), t("Tobias Schmid, Betriebsratsvorsitzender", "Tobias Schmid, chair of the works council")]),
        ],
    },
    "anforderungskatalog-donautal": {
        "title": t("Anforderungskatalog Flottenmanagement", "Requirements catalogue fleet management"),
        "subtitle": t("Donautal Logistik AG · IT / Fuhrpark · Version 1.2", "Donautal Logistik AG · IT / fleet · version 1.2"),
        "letterhead": "Donautal Logistik AG",
        "blocks": [
            ("table", {
                "columns": t(["ID", "Anforderung", "Priorität", "Erfüllt durch Alpenblick"], ["ID", "Requirement", "Priority", "Met by Alpenblick"]),
                "rows": [
                    ["F-01", t("Live-Ortung aller Fahrzeuge im Kartenbild", "Live location of all vehicles on a map"), "Muss", t("ja (Telematik-API)", "yes (telematics API)")],
                    ["F-02", t("Digitale Abfahrtskontrolle per App", "Digital pre-departure check via app"), "Muss", t("ja", "yes")],
                    ["F-03", t("Wartungsplanung mit HU/AU-Fristen", "Maintenance planning with inspection deadlines"), "Muss", t("ja", "yes")],
                    ["F-04", t("Schnittstelle zu SAP S/4HANA (Kostenstellen)", "Interface to SAP S/4HANA (cost centres)"), "Soll", t("über Standard-Connector", "via standard connector")],
                    ["F-05", t("Fahrer-App auch offline nutzbar", "Driver app usable offline"), "Muss", t("ab Release 4.3", "from release 4.3")],
                    ["F-06", t("Single Sign-on mit Entra ID", "Single sign-on with Entra ID"), "Soll", t("ab Release 4.3", "from release 4.3")],
                    ["F-07", t("Datenhaltung in Deutschland", "Data stored in Germany"), "Muss", t("ja (RZ Süd, Nürnberg)", "yes (RZ Süd, Nuremberg)")],
                ],
                "widths": [14, 82, 22, 56],
            }),
        ],
    },
    "leistungsverzeichnis-feldkirch": {
        "title": t("Leistungsverzeichnis LV-2026-114", "Bill of quantities LV-2026-114"),
        "subtitle": t("Stadtwerke Feldkirch · Los 1 Software, Los 2 Einführung", "Stadtwerke Feldkirch · lot 1 software, lot 2 rollout"),
        "letterhead": "Stadtwerke Feldkirch",
        "blocks": [
            ("table", {
                "columns": t(["Pos.", "Leistung", "Menge", "Einheit"], ["No.", "Service", "Qty", "Unit"]),
                "rows": [
                    ["1.1", t("Nutzungslizenzen Instandhaltung (Jahr 1–5)", "Maintenance licences (years 1–5)"), "140", t("Nutzer/Jahr", "users/year")],
                    ["1.2", t("Mobile App inkl. Offline-Betrieb", "Mobile app incl. offline mode"), "95", t("Geräte", "devices")],
                    ["1.3", t("Schnittstelle SAP PM", "SAP PM interface"), "1", t("pauschal", "lump sum")],
                    ["2.1", t("Projektleitung und Konzeption", "Project management and design"), "25", t("Personentage", "person days")],
                    ["2.2", t("Datenmigration Anlagenstamm (ca. 18.000 Objekte)", "Asset master migration (approx. 18,000 objects)"), "1", t("pauschal", "lump sum")],
                    ["2.3", t("Schulung Key User und Monteure", "Training key users and technicians"), "8", t("Tage", "days")],
                ],
                "widths": [14, 100, 24, 36], "right": [2],
            }),
        ],
    },
    "bestellung-kaltenbach": {
        "title": t("Bestellung Lizenzerweiterung", "Purchase order licence extension"),
        "letterhead": "Brauerei Kaltenbach KG · Salzburg",
        "blocks": [
            ("address", (["Alpenblick Software GmbH", "Mariahilfer Straße 123/4", "1060 Wien"], t(["Bestellnummer: BK-4471", "Datum: 18.11.2026", "Ansprechpartner: Georg Kaltenbach"], ["Order number: BK-4471", "Date: 18 Nov 2026", "Contact: Georg Kaltenbach"]))),
            ("p", t("Hiermit bestellen wir verbindlich 8 weitere Lizenzen Alpenblick Cloud Business für unser neues Logistikzentrum in Hallein, anteilig ab 01.12.2026 zum Vertragsende 30.09.2028, zu den Konditionen des Rahmenvertrags.", "We hereby place a binding order for 8 additional Alpenblick Cloud Business licences for our new logistics centre in Hallein, pro rata from 1 Dec 2026 to the end of the contract on 30 Sep 2028, on the terms of the framework agreement.")),
            ("table", {
                "columns": t(["Artikel", "Menge", "Preis/Monat", "Summe/Monat"], ["Item", "Qty", "Price/month", "Total/month"]),
                "rows": [["Alpenblick Cloud Business", "8", m(79), m(632)]],
                "widths": [86, 20, 34, 34], "right": [1, 2, 3],
            }),
            ("signature", [t("Georg Kaltenbach, Geschäftsführer", "Georg Kaltenbach, Managing Director")]),
        ],
    },
}


DOCX = {
    "avv-vorlage": {
        "title": t("Vertrag über die Auftragsverarbeitung (AVV)", "Data Processing Agreement (DPA)"),
        "subtitle": t("gemäß Art. 28 DSGVO – Vorlage Alpenblick Cloud, Fassung 2027 (Prüfung Kanzlei Pichler & Partner)", "under Art. 28 GDPR – Alpenblick Cloud template, 2027 version (review by Kanzlei Pichler & Partner)"),
        "blocks": [
            ("h1", t("1. Gegenstand und Dauer", "1. Subject and duration")),
            ("p", t("Der Auftragsverarbeiter (Alpenblick Software GmbH) verarbeitet personenbezogene Daten im Auftrag des Verantwortlichen (Kunde) ausschließlich zur Erbringung der Leistungen aus dem Hauptvertrag über Alpenblick Cloud. Die Dauer entspricht der Laufzeit des Hauptvertrags.", "The processor (Alpenblick Software GmbH) processes personal data on behalf of the controller (customer) solely to provide the services under the main Alpenblick Cloud agreement. The term follows the main agreement.")),
            ("h1", t("2. Art der Daten und Kreis der Betroffenen", "2. Types of data and data subjects")),
            ("table", {
                "columns": t(["Kategorie Betroffene", "Datenarten"], ["Data subjects", "Types of data"]),
                "rows": [
                    [t("Beschäftigte des Kunden", "Customer employees"), t("Name, dienstliche Kontaktdaten, Einsatzzeiten, Standort während Einsätzen", "Name, business contact details, job times, location during jobs")],
                    [t("Endkunden des Kunden", "Customer’s end customers"), t("Name, Anschrift, Telefonnummer, Auftragsdaten", "Name, address, phone number, order data")],
                    [t("Ansprechpartner von Lieferanten", "Supplier contacts"), t("Name, Funktion, Kontaktdaten", "Name, role, contact details")],
                ],
            }),
            ("h1", t("3. Technische und organisatorische Maßnahmen", "3. Technical and organisational measures")),
            ("bullets", t(
                ["Verschlüsselung aller Daten bei Übertragung (TLS 1.3) und Speicherung (AES-256)", "Rollen- und Rechtekonzept, Zwei-Faktor-Authentifizierung für Administratoren", "Hosting ausschließlich im Rechenzentrum Süd GmbH, Nürnberg (ISO/IEC 27001 zertifiziert)", "Tägliche Sicherungen mit 30 Tagen Aufbewahrung, quartalsweiser Wiederherstellungstest", "Protokollierung administrativer Zugriffe (Audit-Log, 12 Monate)"],
                ["Encryption of all data in transit (TLS 1.3) and at rest (AES-256)", "Role and permission concept, two-factor authentication for administrators", "Hosting exclusively at Rechenzentrum Süd GmbH, Nuremberg (ISO/IEC 27001 certified)", "Daily backups with 30-day retention, quarterly restore test", "Logging of administrative access (audit log, 12 months)"])),
            ("h1", t("4. Unterauftragsverarbeiter", "4. Sub-processors")),
            ("table", {
                "columns": t(["Unternehmen", "Leistung", "Ort"], ["Company", "Service", "Location"]),
                "rows": [["Rechenzentrum Süd GmbH", t("Hosting und Betrieb", "Hosting and operations"), t("Nürnberg, Deutschland", "Nuremberg, Germany")],
                         [t("Mailversand-Dienstleister (EU)", "Email delivery provider (EU)"), t("Versand von Systembenachrichtigungen", "System notification emails"), t("Frankfurt, Deutschland", "Frankfurt, Germany")]],
            }),
            ("h1", t("5. Rechte und Pflichten", "5. Rights and obligations")),
            ("numbered", t(
                ["Der Auftragsverarbeiter verarbeitet Daten nur auf dokumentierte Weisung des Verantwortlichen.", "Verletzungen des Schutzes personenbezogener Daten werden unverzüglich, spätestens binnen 24 Stunden, gemeldet.", "Nach Vertragsende werden alle Daten nach Wahl des Verantwortlichen zurückgegeben oder gelöscht."],
                ["The processor processes data only on documented instructions from the controller.", "Personal data breaches are reported without undue delay, at the latest within 24 hours.", "After the end of the contract all data is returned or deleted at the controller’s choice."])),
            ("signature", [t("Ort, Datum – Verantwortlicher", "Place, date – controller"), t("Wien, Datum – Alpenblick Software GmbH", "Vienna, date – Alpenblick Software GmbH")]),
        ],
    },
    "infosec-richtlinie": {
        "title": t("Informationssicherheitsrichtlinie v2", "Information security policy v2"),
        "subtitle": t("verabschiedet von der Geschäftsführung · gültig ab 1. Dezember 2026", "adopted by management · effective 1 December 2026"),
        "blocks": [
            ("h1", t("1. Zweck", "1. Purpose")),
            ("p", t("Diese Richtlinie legt die Grundsätze fest, mit denen die Alpenblick Software GmbH Vertraulichkeit, Integrität und Verfügbarkeit der Informationen ihrer Kundinnen, Kunden und Mitarbeitenden schützt. Sie ist Teil des ISMS nach ISO/IEC 27001 und berücksichtigt die Anforderungen der NIS2-Richtlinie.", "This policy sets out the principles by which Alpenblick Software GmbH protects the confidentiality, integrity and availability of the information of its customers and employees. It is part of the ISMS according to ISO/IEC 27001 and takes the NIS2 directive into account.")),
            ("h1", t("2. Verantwortlichkeiten", "2. Responsibilities")),
            ("table", {
                "columns": t(["Rolle", "Person", "Aufgabe"], ["Role", "Person", "Responsibility"]),
                "rows": [[t("Gesamtverantwortung", "Overall responsibility"), "Lena Hofer", t("Freigabe der Richtlinien, Ressourcen", "Policy approval, resources")],
                         [t("Informationssicherheitsbeauftragter", "Information security officer"), "Maximilian Gruber", t("Risikoanalyse, Audits, Vorfälle", "Risk analysis, audits, incidents")],
                         [t("Datenschutzkoordination", "Data protection coordination"), "Anna Steiner", t("Verarbeitungsverzeichnis, Betroffenenanfragen", "Processing records, data subject requests")]],
            }),
            ("h1", t("3. Grundsätze", "3. Principles")),
            ("bullets", t(
                ["Zugriff nach dem Need-to-know-Prinzip, jährliche Rezertifizierung der Berechtigungen", "Zwei-Faktor-Authentifizierung für alle Systeme mit Kundendaten", "Sicherheitsupdates innerhalb von 14 Tagen, kritische binnen 72 Stunden", "Meldung von Sicherheitsvorfällen an security@alpenblick.example ohne Verzögerung", "Jährliche Awareness-Schulung für alle Mitarbeitenden"],
                ["Need-to-know access, annual recertification of permissions", "Two-factor authentication for all systems holding customer data", "Security updates within 14 days, critical ones within 72 hours", "Report security incidents to security@alpenblick.example without delay", "Annual awareness training for all employees"])),
        ],
    },
    "angebot-hofmann": {
        "title": t("Angebot Wartungsportal – Hofmann Maschinenbau GmbH", "Proposal maintenance portal – Hofmann Maschinenbau GmbH"),
        "subtitle": t("Angebot AB-2026-0420 · Stuttgart · gültig bis 31.01.2027", "Proposal AB-2026-0420 · Stuttgart · valid until 31 Jan 2027"),
        "blocks": [
            ("p", t("Sehr geehrter Herr Hofmann, Ihre Servicetechniker betreuen rund 2.300 Maschinen bei Kunden in ganz Süddeutschland. Mit dem Wartungsportal von Alpenblick Cloud melden Ihre Kunden Störungen selbst, Ihre Disposition plant Einsätze nach Qualifikation und Ersatzteilverfügbarkeit.", "Dear Mr Hofmann, your service technicians look after about 2,300 machines at customers across southern Germany. With the Alpenblick Cloud maintenance portal your customers report faults themselves and your dispatchers plan jobs by qualification and spare part availability.")),
            ("h1", t("Investition", "Investment")),
            ("table", {
                "columns": t(["Position", "Menge", "Preis", "Summe p. a."], ["Item", "Qty", "Price", "Total p.a."]),
                "rows": [["Alpenblick Cloud Business", "55", "79 €", "52.140 €"], [t("Kundenportal (bis 500 Kundenkonten)", "Customer portal (up to 500 customer accounts)"), "1", "690 €/Monat", "8.280 €"], [t("Einführung (einmalig)", "Rollout (one-off)"), "1", "5.580 €", "5.580 €"], [t("Summe", "Total"), "", "", "66.000 €"]],
            }),
            ("h1", t("Nächste Schritte", "Next steps")),
            ("checklist", t([(True, "Workshop mit Service-Leitung (erledigt am 12.11.)"), (False, "Pilot mit zwei Großkunden im Jänner"), (False, "Entscheidung Geschäftsleitung bis Ende Februar")],
                            [(True, "Workshop with service management (done on 12 Nov)"), (False, "Pilot with two key customers in January"), (False, "Management decision by the end of February")])),
        ],
    },
    "feldkirch-eignung": {
        "title": t("Eignungsnachweise Alpenblick Software GmbH", "Qualification documents Alpenblick Software GmbH"),
        "subtitle": t("zur Ausschreibung SWF-2026-114 der Stadtwerke Feldkirch", "for tender SWF-2026-114 of Stadtwerke Feldkirch"),
        "blocks": [
            ("h1", t("1. Unternehmensdaten", "1. Company data")),
            ("kv", t([("Firma", "Alpenblick Software GmbH"), ("Sitz", "Wien, FN 512345 x"), ("Mitarbeitende", "38"), ("Umsatz 2025", "3,6 Mio. €"), ("Zertifizierung", "ISO/IEC 27001 (Audit Q1 2027)")],
                     [("Company", "Alpenblick Software GmbH"), ("Registered office", "Vienna, FN 512345 x"), ("Employees", "38"), ("Revenue 2025", "€3.6M"), ("Certification", "ISO/IEC 27001 (audit Q1 2027)")])),
            ("h1", t("2. Referenzen", "2. References")),
            ("table", {
                "columns": t(["Kunde", "Branche", "Nutzer", "seit"], ["Customer", "Industry", "Users", "since"]),
                "rows": [["Brauerei Kaltenbach KG", t("Lebensmittel", "Food & beverage"), "45", "2026"], ["Bäckerei Steinbauer GmbH", t("Filialbetrieb", "Branch network"), "10", "2024"], [t("Stadtwerk (Referenz anonymisiert)", "Municipal utility (anonymised reference)"), t("Versorgung", "Utilities"), "120", "2023"]],
            }),
        ],
    },
    "stellenausschreibung-backend": {
        "title": t("Senior Backend Engineer (m/w/d) – Wien oder remote", "Senior Backend Engineer – Vienna or remote"),
        "subtitle": t("Vollzeit · ab sofort · Produkt & Entwicklung", "Full-time · immediate start · Product & Engineering"),
        "blocks": [
            ("p", t("Alpenblick Cloud plant jeden Tag tausende Einsätze von Technikerinnen und Technikern bei Stadtwerken und im Mittelstand. Für unser Team in Wien suchen wir Verstärkung, die mit uns die Offline-Synchronisation und unsere Schnittstellen weiterentwickelt.", "Alpenblick Cloud plans thousands of technician jobs every day for municipal utilities and mid-sized companies. We are looking for someone to join our Vienna team and develop offline sync and our integrations with us.")),
            ("h1", t("Deine Aufgaben", "What you will do")),
            ("bullets", t(["Konzeption und Entwicklung von Services in Rust und TypeScript", "Weiterentwicklung der Synchronisation für die Techniker-App", "Schnittstellen zu SAP PM, Telematik- und ERP-Systemen", "Code-Reviews und Mentoring im Team"],
                          ["Design and build services in Rust and TypeScript", "Evolve sync for the technician app", "Integrations with SAP PM, telematics and ERP systems", "Code reviews and mentoring in the team"])),
            ("h1", t("Was wir bieten", "What we offer")),
            ("bullets", t(["Jahresbruttogehalt ab 68.000 € (KV IT, Überzahlung je nach Erfahrung)", "Bis zu drei Tage Homeoffice pro Woche", "Weiterbildungsbudget 2.000 € pro Jahr", "Klimaticket Österreich"],
                          ["Annual gross salary from €68,000 (depending on experience)", "Up to three remote days per week", "Training budget of €2,000 per year", "Austrian Klimaticket public transport pass"])),
            ("p", t("Bewerbungen bitte an jobs@alpenblick.example – Ansprechpartnerin: Miriam Kovač.", "Please apply to jobs@alpenblick.example – contact: Miriam Kovač.")),
        ],
    },
    "website-texte": {
        "title": t("Website-Texte final (Relaunch 2025)", "Website copy final (2025 relaunch)"),
        "subtitle": t("Archiv – ersetzt durch Kampagnen 2027", "Archive – superseded by the 2027 campaigns"),
        "blocks": [
            ("h1", t("Startseite – Hero", "Home – hero")),
            ("p", t("Einsatzplanung, die mitdenkt. Alpenblick Cloud bringt Ihre Technikerinnen und Techniker zur richtigen Zeit an den richtigen Ort – mit allen Informationen in der App.", "Field scheduling that thinks ahead. Alpenblick Cloud brings your technicians to the right place at the right time – with every detail in the app.")),
            ("h1", t("Vorteile", "Benefits")),
            ("bullets", t(["Bis zu 25 % weniger Leerfahrten", "Wartungsfristen nie mehr verpassen", "Kundenportal statt Telefonschleifen", "Hosting in Deutschland, DSGVO-konform"],
                          ["Up to 25% fewer empty trips", "Never miss maintenance deadlines", "Customer portal instead of phone loops", "Hosted in Germany, GDPR-compliant"])),
        ],
    },
}


PPTX = {
    "investor-update-q4": {
        "title": t("Investor-Update Q4 2026", "Investor update Q4 2026"),
        "slides": [
            {"kind": "cover", "title": t("Investor-Update Q4 2026", "Investor update Q4 2026"), "subtitle": t("Alpenblick Software GmbH · Beiratssitzung", "Alpenblick Software GmbH · advisory board meeting"), "footer": t("Lena Hofer, Geschäftsführerin · vertraulich", "Lena Hofer, Managing Director · confidential")},
            {"kind": "kpis", "title": t("Q4 auf einen Blick", "Q4 at a glance"), "kpis": t([("4,1 Mio. €", "ARR (+31 % ggü. Vorjahr)"), ("212", "zahlende Kunden"), ("38", "NPS (Ziel 45)"), ("0,8 %", "Churn pro Quartal")], [("€4.1M", "ARR (+31% YoY)"), ("212", "paying customers"), ("38", "NPS (target 45)"), ("0.8%", "churn per quarter")]),
             "note": t("Deutschland wächst schneller als geplant: 34 % des Neugeschäfts kommen inzwischen aus Bayern und Baden-Württemberg.", "Germany is growing faster than planned: 34% of new business now comes from Bavaria and Baden-Württemberg.")},
            {"kind": "chart", "chart": "bar", "title": t("ARR-Entwicklung (T€)", "ARR development (k€)"), "categories": ["Q1 25", "Q2 25", "Q3 25", "Q4 25", "Q1 26", "Q2 26", "Q3 26", "Q4 26"],
             "series": [("ARR", [2380, 2560, 2740, 3130, 3350, 3590, 3820, 4100])],
             "notes": t(["Wachstum getrieben durch Business-Paket (+42 %)", "Enterprise-Pipeline 2027: 6 Deals > 50 T€", "Netto-Umsatzbindung 112 %"], ["Growth driven by the Business plan (+42%)", "Enterprise pipeline 2027: 6 deals > €50k", "Net revenue retention 112%"])},
            {"kind": "table", "title": t("Top-Deals in der Pipeline", "Top deals in the pipeline"), "table": t(
                {"columns": ["Kunde", "Phase", "Wert p. a.", "Abschluss"], "rows": [["Donautal Logistik AG", "Angebot", "113.760 €", "Dezember"], ["Stadtwerke Feldkirch", "Verhandlung", "84.000 €", "Februar"], ["Hofmann Maschinenbau", "Qualifiziert", "66.000 €", "März"], ["Nordlicht Energie", "Lead", "30.000 €", "Q2"]]},
                {"columns": ["Customer", "Stage", "Value p.a.", "Close"], "rows": [["Donautal Logistik AG", "Proposal", "€113,760", "December"], ["Stadtwerke Feldkirch", "Negotiation", "€84,000", "February"], ["Hofmann Maschinenbau", "Qualified", "€66,000", "March"], ["Nordlicht Energie", "Lead", "€30,000", "Q2"]]})},
            {"kind": "timeline", "title": t("Produkt 2027", "Product 2027"), "steps": t([("Q1", "Release 4.3: Offline-Modus, SSO Entra ID"), ("Q2", "Kundenportal-Relaunch (BFSG)"), ("Q3", "KI-gestützte Tourenplanung"), ("Q4", "Marktplatz für Partner-Integrationen")],
                                                                            [("Q1", "Release 4.3: offline mode, SSO with Entra ID"), ("Q2", "Customer portal relaunch (BFSG)"), ("Q3", "AI-assisted route planning"), ("Q4", "Marketplace for partner integrations")])},
            {"kind": "bullets", "title": t("Bitte an den Beirat", "Asks of the advisory board"), "items": t(["Kontakte zu zwei weiteren Stadtwerken in Bayern", "Freigabe Budget Büro München (Erweiterung auf 8 Plätze)", "Feedback zur Preisgestaltung Enterprise 2027"], ["Introductions to two more municipal utilities in Bavaria", "Approval of the Munich office budget (expansion to 8 desks)", "Feedback on 2027 enterprise pricing"]),
             "notes_text": t("Hinweis: Zahlen vorläufig, Abschluss Q4 erst am 15. Jänner final.", "Note: figures are preliminary, Q4 close is final on 15 January.")},
        ],
    },
    "vortrag-wko": {
        "title": t("Digitalisierung im Außendienst – Vortrag WKO", "Digitalising field service – WKO talk"),
        "slides": [
            {"kind": "cover", "title": t("Digitalisierung im Außendienst", "Digitalising field service"), "subtitle": t("Was Mittelständler von Stadtwerken lernen können", "What mid-sized companies can learn from utilities"), "footer": t("Lena Hofer · WKO Digitalisierungstag Wien", "Lena Hofer · WKO digitalisation day Vienna")},
            {"kind": "bullets", "title": t("Drei Thesen", "Three theses"), "items": t(["Papier ist der teuerste Datenträger im Außendienst", "Kundinnen und Kunden erwarten Statusmeldungen wie bei Paketen", "Ohne Offline-Fähigkeit keine Akzeptanz bei Technikern"], ["Paper is the most expensive data carrier in field service", "Customers expect status updates like with parcels", "Without offline capability, technicians won’t adopt it"])},
            {"kind": "chart", "chart": "line", "title": t("Effekte nach 12 Monaten (Index)", "Effects after 12 months (index)"), "categories": t(["Start", "3 M", "6 M", "9 M", "12 M"], ["Start", "3 m", "6 m", "9 m", "12 m"]),
             "series": t([("Leerfahrten", [100, 92, 84, 79, 76]), ("Rückfragen", [100, 80, 66, 58, 52])], [("Empty trips", [100, 92, 84, 79, 76]), ("Follow-up calls", [100, 80, 66, 58, 52])]),
             "notes": t(["Durchschnitt aus 14 Kundenprojekten", "Größter Hebel: Disposition mit Qualifikationen"], ["Average of 14 customer projects", "Biggest lever: dispatch by qualification"])},
            {"kind": "bullets", "title": t("Fragen?", "Questions?"), "items": t(["lena.hofer@alpenblick.example", "alpenblick.example/digitalisierungstag"], ["lena.hofer@alpenblick.example", "alpenblick.example/digitalisation-day"])},
        ],
    },
    "schulung-disponenten": {
        "title": t("Schulung Einsatzplanung für Disponenten", "Training: field scheduling for dispatchers"),
        "slides": [
            {"kind": "cover", "title": t("Einsatzplanung für Disponenten", "Field scheduling for dispatchers"), "subtitle": t("Schulung für neue Kunden · 90 Minuten", "Training for new customers · 90 minutes"), "footer": "Jonas Berger · Customer Success"},
            {"kind": "timeline", "title": t("Ablauf", "Agenda"), "steps": t([("15 min", "Überblick und Plantafel"), ("30 min", "Einsätze planen und verschieben"), ("25 min", "Wartungspläne und Fristen"), ("20 min", "Kundenportal und Rückmeldungen")],
                                                                     [("15 min", "Overview and planning board"), ("30 min", "Plan and move jobs"), ("25 min", "Maintenance plans and deadlines"), ("20 min", "Customer portal and feedback")])},
            {"kind": "bullets", "title": t("Tipps aus der Praxis", "Tips from practice"), "items": t(["Qualifikationen vollständig pflegen – sonst schlägt die Planung falsche Techniker vor", "Pufferzeiten pro Region definieren", "Status „unterwegs“ automatisch per App setzen lassen"], ["Keep qualifications complete – otherwise planning suggests the wrong technicians", "Define buffer times per region", "Let the app set the “on the way” status automatically"])},
        ],
    },
    "webinar-nis2": {
        "title": t("Webinar: NIS2 für Stadtwerke", "Webinar: NIS2 for municipal utilities"),
        "slides": [
            {"kind": "cover", "title": t("NIS2 für Stadtwerke", "NIS2 for municipal utilities"), "subtitle": t("Was jetzt zu tun ist – Webinar", "What to do now – webinar"), "footer": t("Katharina Huber & Maximilian Gruber", "Katharina Huber & Maximilian Gruber")},
            {"kind": "bullets", "title": t("Pflichten im Überblick", "Obligations at a glance"), "items": t(["Risikomanagement und Sicherheitsmaßnahmen", "Meldung erheblicher Vorfälle binnen 24 Stunden", "Verantwortung und Schulung der Geschäftsleitung", "Sicherheit in der Lieferkette"], ["Risk management and security measures", "Report significant incidents within 24 hours", "Accountability and training of management", "Supply chain security"])},
            {"kind": "chart", "chart": "pie", "title": t("Wo Stadtwerke stehen (Umfrage, n = 42)", "Where utilities stand (survey, n = 42)"), "categories": t(["umgesetzt", "in Arbeit", "nicht begonnen"], ["implemented", "in progress", "not started"]), "series": t([("Anteil", [21, 55, 24])], [("Share", [21, 55, 24])]),
             "notes": t(["Größte Lücke: Lieferkette", "Alpenblick unterstützt mit Audit-Log-Export"], ["Biggest gap: supply chain", "Alpenblick helps with audit log export"])},
        ],
    },
}


def months(lang):
    return ["Jän", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"] if lang == "de" else ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


XLSX = {
    "nis2-massnahmen": {
        "title": t("NIS2-Maßnahmenplan", "NIS2 action plan"),
        "sheets": [{
            "name": t("Maßnahmen", "Actions"),
            "columns": t(["Nr.", "Maßnahme", "Bereich", "Verantwortlich", "Fällig", "Status", "Fortschritt"], ["No.", "Action", "Area", "Owner", "Due", "Status", "Progress"]),
            "rows": t(
                [[1, "Asset-Inventar vervollständigen", "IT", "Maximilian Gruber", "15.12.2026", "in Arbeit", 0.7], [2, "Incident-Response-Plan mit 24-h-Meldung", "Organisation", "Maximilian Gruber", "31.01.2027", "offen", 0.2], [3, "Lieferantenbewertung RZ Süd", "Lieferkette", "Anna Steiner", "20.12.2026", "erledigt", 1.0], [4, "Schulung Geschäftsführung", "Organisation", "Lena Hofer", "15.01.2027", "geplant", 0.0], [5, "MFA für alle Admin-Konten", "IT", "David Novak", "30.11.2026", "erledigt", 1.0], [6, "Backup-Wiederherstellungstest", "IT", "David Novak", "10.01.2027", "in Arbeit", 0.5], [7, "Schwachstellen-Scan monatlich", "IT", "Felix Brandstätter", "laufend", "in Arbeit", 0.6], [8, "Notfallhandbuch aktualisieren", "Organisation", "Tobias Schmid", "28.02.2027", "offen", 0.1]],
                [[1, "Complete asset inventory", "IT", "Maximilian Gruber", "15 Dec 2026", "in progress", 0.7], [2, "Incident response plan with 24-h reporting", "Organisation", "Maximilian Gruber", "31 Jan 2027", "open", 0.2], [3, "Supplier assessment RZ Süd", "Supply chain", "Anna Steiner", "20 Dec 2026", "done", 1.0], [4, "Management training", "Organisation", "Lena Hofer", "15 Jan 2027", "planned", 0.0], [5, "MFA for all admin accounts", "IT", "David Novak", "30 Nov 2026", "done", 1.0], [6, "Backup restore test", "IT", "David Novak", "10 Jan 2027", "in progress", 0.5], [7, "Monthly vulnerability scan", "IT", "Felix Brandstätter", "ongoing", "in progress", 0.6], [8, "Update emergency handbook", "Organisation", "Tobias Schmid", "28 Feb 2027", "open", 0.1]]),
            "widths": [6, 44, 16, 22, 14, 14, 12], "formats": {"G": "0%"},
        }],
    },
    "feldkirch-bieterfragen": {
        "title": t("Bieterfragen Feldkirch", "Bidder questions Feldkirch"),
        "sheets": [{
            "name": t("Fragen", "Questions"),
            "columns": t(["Nr.", "Frage", "Gestellt am", "Antwort Vergabestelle"], ["No.", "Question", "Asked on", "Answer from tender office"]),
            "rows": t(
                [[1, "Ist ein Hosting in Deutschland zulässig?", "18.11.2026", "Ja, Hosting innerhalb der EU ist zulässig."], [2, "Wie viele mobile Geräte sind offline zu betreiben?", "18.11.2026", "Rund 95 Geräte, davon 60 in Wasser/Fernwärme."], [3, "Gibt es eine bestehende SAP-PM-Schnittstelle?", "20.11.2026", "Ja, über SAP PI; Dokumentation folgt."], [4, "Sind Referenzen aus Deutschland gleichwertig?", "22.11.2026", "Ja."], [5, "Wird eine Teststellung erwartet?", "25.11.2026", "Optional im Rahmen der Präsentation."]],
                [[1, "Is hosting in Germany permitted?", "18 Nov 2026", "Yes, hosting within the EU is permitted."], [2, "How many mobile devices must work offline?", "18 Nov 2026", "About 95 devices, 60 of them in water/district heating."], [3, "Is there an existing SAP PM interface?", "20 Nov 2026", "Yes, via SAP PI; documentation to follow."], [4, "Are references from Germany equivalent?", "22 Nov 2026", "Yes."], [5, "Is a test installation expected?", "25 Nov 2026", "Optional as part of the presentation."]]),
            "widths": [6, 50, 14, 52],
        }],
    },
    "messebudget": {
        "title": t("Messebudget 2027", "Trade fair budget 2027"),
        "sheets": [{
            "name": t("Budget", "Budget"),
            "columns": t(["Position", "Plan (€)", "Ist (€)", "Abweichung (€)"], ["Item", "Plan (€)", "Actual (€)", "Variance (€)"]),
            "rows": t(
                [["Standfläche 30 m² (Eckstand)", 11400, 11400, "=C2-B2"], ["Messebau und Grafik", 9800, 7350, "=C3-B3"], ["Reise und Hotel (6 Personen)", 4200, 0, "=C4-B4"], ["Catering am Stand", 1800, 0, "=C5-B5"], ["Giveaways und Druck", 1500, 1240, "=C6-B6"], ["Lead-Scanner und Messe-App", 650, 650, "=C7-B7"]],
                [["Booth space 30 m² (corner)", 11400, 11400, "=C2-B2"], ["Booth construction and graphics", 9800, 7350, "=C3-B3"], ["Travel and hotel (6 people)", 4200, 0, "=C4-B4"], ["Catering at the booth", 1800, 0, "=C5-B5"], ["Giveaways and print", 1500, 1240, "=C6-B6"], ["Lead scanner and fair app", 650, 650, "=C7-B7"]]),
            "totals": [t(["Summe", "=SUM(B2:B7)", "=SUM(C2:C7)", "=C8-B8"], ["Total", "=SUM(B2:B7)", "=SUM(C2:C7)", "=C8-B8"])],
            "widths": [40, 14, 14, 16], "formats": {"B": "#,##0 €", "C": "#,##0 €", "D": "#,##0 €"},
        }],
    },
    "rueckstellungen": {
        "title": t("Rückstellungen 2026", "Provisions 2026"),
        "sheets": [{
            "name": t("Rückstellungen", "Provisions"),
            "columns": t(["Art", "Stand 01.01.", "Verbrauch", "Zuführung", "Stand 31.12."], ["Type", "Balance 1 Jan", "Used", "Added", "Balance 31 Dec"]),
            "rows": t(
                [["Nicht konsumierte Urlaube", 96000, 61000, 72000, "=B2-C2+D2"], ["Prämien Vertrieb", 48000, 48000, 57000, "=B3-C3+D3"], ["Abschluss- und Prüfungskosten", 14000, 12500, 15500, "=B4-C4+D4"], ["Gewährleistung Projekte", 9000, 2100, 6000, "=B5-C5+D5"]],
                [["Unused holidays", 96000, 61000, 72000, "=B2-C2+D2"], ["Sales bonuses", 48000, 48000, 57000, "=B3-C3+D3"], ["Closing and audit costs", 14000, 12500, 15500, "=B4-C4+D4"], ["Project warranties", 9000, 2100, 6000, "=B5-C5+D5"]]),
            "totals": [t(["Summe", "=SUM(B2:B5)", "=SUM(C2:C5)", "=SUM(D2:D5)", "=SUM(E2:E5)"], ["Total", "=SUM(B2:B5)", "=SUM(C2:C5)", "=SUM(D2:D5)", "=SUM(E2:E5)"])],
            "widths": [34, 16, 14, 14, 16], "formats": {c: "#,##0 €" for c in "BCDE"},
        }],
    },
    "budget-kostenstellen": {
        "title": t("Budget 2027 – Kostenstellen", "Budget 2027 – cost centres"),
        "sheets": [{
            "name": t("Kostenstellen", "Cost centres"),
            "columns": t(["Kostenstelle", "Verantwortlich", "Personal", "Sachkosten", "Gesamt"], ["Cost centre", "Owner", "Personnel", "Other costs", "Total"]),
            "rows": t(
                [["100 Geschäftsführung", "Lena Hofer", 310000, 84000, "=C2+D2"], ["200 Vertrieb DACH", "Sophie Wagner", 690000, 210000, "=C3+D3"], ["300 Produkt & Entwicklung", "Maximilian Gruber", 1720000, 380000, "=C4+D4"], ["400 Customer Success & Support", "Jonas Berger", 540000, 46000, "=C5+D5"], ["500 Marketing", "Katharina Huber", 180000, 260000, "=C6+D6"], ["600 Finanzen & People", "Anna Steiner", 260000, 72000, "=C7+D7"]],
                [["100 Management", "Lena Hofer", 310000, 84000, "=C2+D2"], ["200 Sales DACH", "Sophie Wagner", 690000, 210000, "=C3+D3"], ["300 Product & Engineering", "Maximilian Gruber", 1720000, 380000, "=C4+D4"], ["400 Customer Success & Support", "Jonas Berger", 540000, 46000, "=C5+D5"], ["500 Marketing", "Katharina Huber", 180000, 260000, "=C6+D6"], ["600 Finance & People", "Anna Steiner", 260000, 72000, "=C7+D7"]]),
            "totals": [t(["Summe", "", "=SUM(C2:C7)", "=SUM(D2:D7)", "=SUM(E2:E7)"], ["Total", "", "=SUM(C2:C7)", "=SUM(D2:D7)", "=SUM(E2:E7)"])],
            "widths": [34, 22, 16, 16, 16], "formats": {c: "#,##0 €" for c in "CDE"},
        }],
    },
    "gehaltsbaender": {
        "title": t("Gehaltsbänder 2027", "Salary bands 2027"),
        "sheets": [{
            "name": t("Bänder", "Bands"),
            "columns": t(["Stufe", "Rolle (Beispiel)", "Minimum", "Mitte", "Maximum"], ["Level", "Role (example)", "Minimum", "Midpoint", "Maximum"]),
            "rows": t(
                [["L1", "Werkstudent:in", 24000, 27000, 30000], ["L2", "Junior Developer", 46000, 51000, 56000], ["L3", "Developer / Customer Success", 54000, 61000, 68000], ["L4", "Senior Developer", 68000, 76000, 84000], ["L5", "Lead / Principal", 82000, 92000, 102000]],
                [["L1", "Working student", 24000, 27000, 30000], ["L2", "Junior developer", 46000, 51000, 56000], ["L3", "Developer / Customer Success", 54000, 61000, 68000], ["L4", "Senior developer", 68000, 76000, 84000], ["L5", "Lead / Principal", 82000, 92000, 102000]]),
            "widths": [8, 34, 14, 14, 14], "formats": {c: "#,##0 €" for c in "CDE"},
        }],
    },
}
