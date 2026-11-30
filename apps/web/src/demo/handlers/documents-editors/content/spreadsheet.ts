/**
 * Native spreadsheet content: the golden workbook the backend starts every
 * spreadsheet from, plus sheets written with the app's own importer
 * (`importSpreadsheetSheets`). Formulas are calculated by the app's engine.
 */
import type {
  SpreadsheetCell,
  SpreadsheetCells,
} from '@macro-inc/spreadsheet/spreadsheet-document';
import {
  importSpreadsheetSheets,
  type SpreadsheetSheetInput,
} from '@macro-inc/spreadsheet/workbook-document';
import { LoroDoc } from 'loro-crdt';
import { ids } from '../../../store/ids';
import type { DemoLocale } from '../../../store/types';
import { bytesFromBase64 } from '../model';

/** `static_assets/spreadsheet-golden.1.bin`, the backend's new-spreadsheet seed. */
const SPREADSHEET_GOLDEN =
  'bG9ybwAAAAAAAAAAAAAAAOmICKwAA5oAAABMT1JPAAABAAEBEAEAAAAAAAAAAAEBAAAAAAAFAQAAAQAGAQQBAAACHg1mb3JtYXRWZXJzaW9uD3NwcmVhZHNoZWV0TWV0YQAOAQQCAQACAQACAQsCAQEAAgMBAAIAZnIBAAAAAgB2dgEAAgAAVgBeAAMAbDZ6KwEAAAAFAAAADAAAAAAAAAAAAAAAAAAAAgB2dhhvwQd3AAAAZAAAAExPUk8AAAEAAQ1mb3JtYXRWZXJzaW9uAwIAAQAAAAAAAAAAAAAAAAEA9He5kQEAAAAFAAAAEQCAD3NwcmVhZHNoZWV0TWV0YQARAIAPc3ByZWFkc2hlZXRNZXRhdXUVey0AAAAAAAAA';

type Row = (string | number | SpreadsheetCell)[];
type Sheet = {
  name: string;
  header: string[];
  rows: Row[];
  widths?: number[];
  /** Number format per column letter. */
  formats?: Record<string, SpreadsheetCell['format']>;
};
type Workbook = (locale: DemoLocale) => Sheet[];

const COLUMNS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const HEADER: Partial<SpreadsheetCell> = {
  bold: true,
  fillColor: '#1F4E79',
  textColor: '#FFFFFF',
};

function cellsOf(sheet: Sheet): SpreadsheetCells {
  const cells: SpreadsheetCells = {};
  sheet.header.forEach((label, column) => {
    cells[`${COLUMNS[column]}1`] = { value: label, ...HEADER };
  });
  sheet.rows.forEach((row, index) => {
    row.forEach((item, column) => {
      const letter = COLUMNS[column] ?? 'Z';
      const format = sheet.formats?.[letter];
      const base: SpreadsheetCell =
        typeof item === 'object' ? item : { value: String(item) };
      if (base.value === '') return;
      cells[`${letter}${index + 2}`] = format ? { format, ...base } : base;
    });
  });
  return cells;
}

function toInput(sheet: Sheet): SpreadsheetSheetInput {
  return {
    name: sheet.name,
    cells: cellsOf(sheet),
    rowCount: Math.max(100, sheet.rows.length + 20),
    columnWidths: Object.fromEntries(
      (sheet.widths ?? []).map((width, index) => [index, width])
    ),
  };
}

const bold = (value: string | number): SpreadsheetCell => ({
  value: String(value),
  bold: true,
});

const MONTHS = {
  de: ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};

const REVENUE_PLAN: Workbook = (locale) => {
  const de = locale === 'de';
  const lines: [string, number, number][] = [
    [de ? 'Starter (29 €)' : 'Starter (€29)', 410, 4],
    [de ? 'Business (79 €)' : 'Business (€79)', 2380, 45],
    [de ? 'Enterprise' : 'Enterprise', 1260, 30],
    [de ? 'Einführung & Schulung' : 'Rollout & training', 160, 8],
  ];
  const months = MONTHS[locale];
  const revenue: Sheet = {
    name: de ? 'Umsatz' : 'Revenue',
    header: [de ? 'Erlöse (T€)' : 'Revenue (k€)', ...months, de ? 'Summe' : 'Total'],
    rows: [
      ...lines.map(([label, base, growth], line) => [
        label,
        ...months.map((_, month) =>
          String(Math.round((base / 12 + (growth * month) / 12) * 10) / 10)
        ),
        `=SUM(B${line + 2}:M${line + 2})`,
      ]),
      [
        bold(de ? 'Gesamt' : 'Total'),
        ...months.map((_, month) => {
          const column = COLUMNS[month + 1];
          return bold(`=SUM(${column}2:${column}5)`);
        }),
        bold('=SUM(N2:N5)'),
      ],
      [de ? 'Wachstum ggü. Vormonat' : 'Growth vs previous month', '', ...months.slice(1).map((_, month) => {
        const column = COLUMNS[month + 2];
        const previous = COLUMNS[month + 1];
        return { value: `=${column}6/${previous}6-1`, format: 'percent' as const, decimals: 1 };
      })],
    ],
    widths: [180, ...months.map(() => 72), 90],
  };
  const costs: Sheet = {
    name: de ? 'Kosten' : 'Costs',
    header: [de ? 'Kostenart (T€)' : 'Cost type (k€)', 'Q1', 'Q2', 'Q3', 'Q4', de ? 'Summe' : 'Total'],
    rows: [
      [de ? 'Personal' : 'Personnel', 1225, 1260, 1290, 1340, '=SUM(B2:E2)'],
      ['Hosting (RZ Süd)', 117, 121, 126, 130, '=SUM(B3:E3)'],
      [de ? 'Marketing & Messen' : 'Marketing & fairs', 123, 84, 70, 96, '=SUM(B4:E4)'],
      [de ? 'Miete & Büro' : 'Rent & office', 138, 138, 145, 145, '=SUM(B5:E5)'],
      [de ? 'Sonstiges' : 'Other', 64, 58, 61, 72, '=SUM(B6:E6)'],
      [bold(de ? 'Gesamt' : 'Total'), bold('=SUM(B2:B6)'), bold('=SUM(C2:C6)'), bold('=SUM(D2:D6)'), bold('=SUM(E2:E6)'), bold('=SUM(F2:F6)')],
    ],
    widths: [180, 80, 80, 80, 80, 90],
  };
  const result: Sheet = {
    name: de ? 'Ergebnis' : 'Result',
    header: [de ? 'Kennzahl' : 'Metric', de ? 'Wert' : 'Value'],
    rows: [
      [de ? 'Umsatz 2027 (T€)' : 'Revenue 2027 (k€)', `='${de ? 'Umsatz' : 'Revenue'}'!N6`],
      [de ? 'Kosten 2027 (T€)' : 'Costs 2027 (k€)', `='${de ? 'Kosten' : 'Costs'}'!F7`],
      [bold('EBIT (T€)'), bold('=B2-B3')],
      [de ? 'EBIT-Marge' : 'EBIT margin', { value: '=B4/B2', format: 'percent', decimals: 1 }],
    ],
    widths: [200, 120],
  };
  return [revenue, costs, result];
};

const KPI_COCKPIT: Workbook = (locale) => {
  const de = locale === 'de';
  return [
    {
      name: de ? 'Cockpit' : 'Cockpit',
      header: [de ? 'Kennzahl' : 'Metric', de ? 'Ziel' : 'Target', 'Sep', 'Okt', 'Nov', de ? 'Trend' : 'Trend'],
      rows: [
        ['ARR (T€)', 4800, 3820, 3960, 4100, '=E2-C2'],
        [de ? 'Zahlende Kunden' : 'Paying customers', 240, 198, 205, 212, '=E3-C3'],
        ['NPS', 45, 36, 37, 38, '=E4-C4'],
        [de ? 'Churn pro Quartal' : 'Churn per quarter', { value: '0.01', format: 'percent' }, { value: '0.011', format: 'percent' }, { value: '0.009', format: 'percent' }, { value: '0.008', format: 'percent' }, { value: '=E5-C5', format: 'percent', decimals: 1 }],
        [de ? 'Erstreaktion Support (h)' : 'Support first response (h)', 2, 3.9, 3.6, 3.4, '=E6-C6'],
        [de ? 'Mitarbeitende' : 'Employees', 42, 36, 37, 38, '=E7-C7'],
        [de ? 'Liquidität (T€)' : 'Cash (k€)', 800, 1190, 1240, 1284, '=E8-C8'],
      ],
      widths: [220, 90, 80, 80, 80, 80],
    },
  ];
};

const PRICING: Workbook = (locale) => {
  const de = locale === 'de';
  return [
    {
      name: de ? 'Kalkulation' : 'Calculator',
      header: [de ? 'Eingabe' : 'Input', de ? 'Wert' : 'Value', de ? 'Hinweis' : 'Note'],
      rows: [
        [de ? 'Nutzerinnen und Nutzer' : 'Users', 150, de ? 'Enterprise ab 100' : 'Enterprise from 100'],
        [de ? 'Listenpreis pro Monat' : 'List price per month', { value: '79', format: 'currency' }, 'Business'],
        [de ? 'Laufzeit (Monate)' : 'Term (months)', 36, ''],
        [de ? 'Rabatt Laufzeit' : 'Term discount', { value: '=IF(B4>=36,0.08,IF(B4>=24,0.05,0))', format: 'percent' }, de ? 'laut Preisliste' : 'per price list'],
        [de ? 'Rabatt Menge' : 'Volume discount', { value: '=IF(B2>=100,0.05,0)', format: 'percent' }, de ? 'Freigabe Vertriebsleitung' : 'Head of sales approval'],
        [bold(de ? 'Jahreswert netto' : 'Annual value net'), { value: '=B2*B3*12*(1-B5-B6)', format: 'currency', bold: true }, ''],
        [de ? 'Einführung (einmalig)' : 'Rollout (one-off)', { value: '14800', format: 'currency' }, ''],
        [bold(de ? 'Vertragswert gesamt' : 'Total contract value'), { value: '=B7*B4/12+B8', format: 'currency', bold: true }, ''],
      ],
      widths: [220, 140, 220],
    },
  ];
};

const QA_PLAN: Workbook = (locale) => {
  const de = locale === 'de';
  const status = de ? ['bestanden', 'offen', 'fehlgeschlagen'] : ['passed', 'open', 'failed'];
  const cases = de
    ? ['Login mit Entra ID', 'Offline-Einsatz abschließen', 'Konflikt Statusänderung', 'Foto mit Anmerkung', 'Audit-Log-Export CSV', 'Plantafel 300 Einsätze', 'Kundenportal Störung melden', 'Wartungsplan aus Vorlage', 'SAP-PM-Rückmeldung', 'Android Flugmodus']
    : ['Login with Entra ID', 'Complete job offline', 'Status change conflict', 'Annotated photo', 'Audit log CSV export', 'Planning board 300 jobs', 'Customer portal fault report', 'Maintenance plan from template', 'SAP PM confirmation', 'Android flight mode'];
  const testers = ['David Novak', 'Felix Brandstätter', 'Tobias Schmid', 'Elif Yılmaz', 'Lukas Mayer'];
  return [
    {
      name: de ? 'Testfälle' : 'Test cases',
      header: ['ID', de ? 'Testfall' : 'Test case', de ? 'Tester:in' : 'Tester', 'Status', de ? 'Bemerkung' : 'Note'],
      rows: cases.map((name, index) => [
        `QA-${String(index + 1).padStart(3, '0')}`,
        name,
        testers[index % testers.length]!,
        status[index % 7 === 3 ? 2 : index % 3 === 1 ? 1 : 0]!,
        index % 7 === 3 ? (de ? 'Ticket DEV-2317' : 'Ticket DEV-2317') : '',
      ]),
      widths: [80, 260, 160, 120, 180],
    },
  ];
};

const HEALTH: Workbook = (locale) => {
  const de = locale === 'de';
  return [
    {
      name: 'Health Score',
      header: [de ? 'Kunde' : 'Customer', de ? 'Nutzung' : 'Usage', 'NPS', 'Tickets', de ? 'Score' : 'Score', de ? 'Ampel' : 'Status'],
      rows: [
        ['Brauerei Kaltenbach KG', 92, 52, 4, '=ROUND(B2*0.5+C2*0.4-D2*2,0)', '=IF(E2>=60,"🟢",IF(E2>=40,"🟡","🔴"))'],
        ['Bäckerei Steinbauer GmbH', 78, 41, 6, '=ROUND(B3*0.5+C3*0.4-D3*2,0)', '=IF(E3>=60,"🟢",IF(E3>=40,"🟡","🔴"))'],
        ['Bergwerk Outdoor GmbH', 55, 30, 9, '=ROUND(B4*0.5+C4*0.4-D4*2,0)', '=IF(E4>=60,"🟢",IF(E4>=40,"🟡","🔴"))'],
        ['Praxisgemeinschaft Dr. Weber', 40, 22, 3, '=ROUND(B5*0.5+C5*0.4-D5*2,0)', '=IF(E5>=60,"🟢",IF(E5>=40,"🟡","🔴"))'],
        ['Zirbenholz Möbelmanufaktur', 18, 5, 12, '=ROUND(B6*0.5+C6*0.4-D6*2,0)', '=IF(E6>=60,"🟢",IF(E6>=40,"🟡","🔴"))'],
      ],
      widths: [240, 90, 70, 80, 80, 70],
    },
  ];
};

const CONTENT_CALENDAR: Workbook = (locale) => {
  const de = locale === 'de';
  const posts = de
    ? [['KW 49', 'Rückblick Release 4.2: Plantafel 3× schneller', 'Katharina Huber', 'geplant'], ['KW 50', 'Kundenstimme Brauerei Kaltenbach (Video)', 'Katharina Huber', 'in Arbeit'], ['KW 51', 'Weihnachtsgruß aus Wien', 'Elif Yılmaz', 'freigegeben'], ['KW 2', 'NIS2: 5 Fragen für Stadtwerke', 'Maximilian Gruber', 'Idee'], ['KW 3', 'Teaser Offline-Modus', 'Lukas Mayer', 'Idee'], ['KW 4', 'Stellenanzeige Senior Backend', 'Miriam Kovač', 'geplant']]
    : [['Wk 49', 'Release 4.2 recap: planning board 3× faster', 'Katharina Huber', 'planned'], ['Wk 50', 'Customer story Brauerei Kaltenbach (video)', 'Katharina Huber', 'in progress'], ['Wk 51', 'Season’s greetings from Vienna', 'Elif Yılmaz', 'approved'], ['Wk 2', 'NIS2: 5 questions for utilities', 'Maximilian Gruber', 'idea'], ['Wk 3', 'Offline mode teaser', 'Lukas Mayer', 'idea'], ['Wk 4', 'Job ad senior backend', 'Miriam Kovač', 'planned']];
  return [
    {
      name: 'LinkedIn',
      header: [de ? 'Woche' : 'Week', 'Thema', de ? 'Verantwortlich' : 'Owner', 'Status'].map((label, index) =>
        index === 1 && !de ? 'Topic' : label
      ),
      rows: posts,
      widths: [80, 340, 170, 110],
    },
  ];
};

const WORKBOOKS: Record<string, Workbook> = {
  'umsatzplanung-2027': REVENUE_PLAN,
  kennzahlen: KPI_COCKPIT,
  preiskalkulation: PRICING,
  'qa-testplan': QA_PLAN,
  'health-scores': HEALTH,
  redaktionsplan: CONTENT_CALENDAR,
};

function workbookFor(documentId: string, contentKey?: string | null) {
  if (contentKey && WORKBOOKS[contentKey]) return WORKBOOKS[contentKey];
  for (const [key, workbook] of Object.entries(WORKBOOKS)) {
    if (ids.uuid(`doc:${key}`) === documentId) return workbook;
  }
  return undefined;
}

export function spreadsheetSnapshot(
  documentId: string,
  locale: DemoLocale,
  contentKey?: string | null
): Uint8Array {
  const doc = new LoroDoc();
  doc.import(bytesFromBase64(SPREADSHEET_GOLDEN));
  const workbook = workbookFor(documentId, contentKey);
  if (!workbook) return doc.export({ mode: 'snapshot' });
  doc.setPeerId(7n);
  importSpreadsheetSheets(doc, workbook(locale).map(toInput), true);
  doc.commit();
  return doc.export({ mode: 'snapshot' });
}

