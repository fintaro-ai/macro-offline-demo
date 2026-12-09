/**
 * Live editing of a database, two agents at once. Mara creates a customer
 * table: she names the first column, adds the others (one is a select), then
 * fills six rows cell by cell with the values as they came in, uneven:
 * countries spelled out, phone numbers in different styles, names in capitals.
 * Jonas follows one row behind and normalises them in the same grid: country
 * codes, phone numbers in one format, the spelling of names and cities, and
 * sets each checked row's status. The open grid shows every cell as it lands,
 * with the agent's box and colour on it.
 *
 * Every company is invented, phone numbers use the reserved 555 range. Adapter
 * and ops: `adapters/database.ts`.
 */
import { ids } from '../../../store/ids';
import { registerLiveScene } from '../../registry';
import type { LiveScene, LiveText, PlanStep } from '../../types';
import { type CellValue, registerDatabaseScene } from './adapters/database';
import { op, pause, status, text } from './plan';

const FILE_ID = ids.uuid('live-edit:database-customers');

/** A text that is the same in both languages. */
const same = (value: string): LiveText => text(value, value);

type Customer = {
  /** What arrives: uneven. */
  company: string;
  city: string;
  country: LiveText;
  phone: string;
  employees: number;
  /** What Jonas makes of it; a field that needs no change is left out. */
  fix: {
    company?: string;
    city?: string;
    country: string;
    phone: string;
  };
};

/** Six customers, as they came in and as they are cleaned up. */
export const CUSTOMERS: readonly Customer[] = [
  {
    company: 'Alpental Bau GmbH',
    city: 'Innsbruck',
    country: text('Österreich', 'Austria'),
    phone: '0043 512 555 101',
    employees: 48,
    fix: { country: 'AT', phone: '+43 512 555 101' },
  },
  {
    company: 'NORDWIND Logistik',
    city: 'hamburg',
    country: text('deutschland', 'germany'),
    phone: '040/555 0142',
    employees: 120,
    fix: {
      company: 'Nordwind Logistik',
      city: 'Hamburg',
      country: 'DE',
      phone: '+49 40 555 0142',
    },
  },
  {
    company: 'Seeblick Hotels AG',
    city: 'Luzern',
    country: text('Schweiz', 'Switzerland'),
    phone: '041 555 01 77',
    employees: 35,
    fix: { country: 'CH', phone: '+41 41 555 01 77' },
  },
  {
    company: 'Rheinkontor Beratung',
    city: 'köln',
    country: text('Deutschland', 'Germany'),
    phone: '+49 (221) 555-0190',
    employees: 22,
    fix: { city: 'Köln', country: 'DE', phone: '+49 221 555 0190' },
  },
  {
    company: 'Donau Werkstätten',
    city: 'Linz',
    country: text('Österreich', 'Austria'),
    phone: '0732 555 0133',
    employees: 64,
    fix: { country: 'AT', phone: '+43 732 555 0133' },
  },
  {
    company: 'Bergmann Elektro KG',
    city: 'Graz',
    country: same('AT'),
    phone: '0316 555 0166',
    employees: 17,
    fix: { country: 'AT', phone: '+43 316 555 0166' },
  },
];

export const COLUMNS = {
  name: 'name',
  city: 'city',
  country: 'country',
  phone: 'phone',
  employees: 'employees',
  status: 'status',
} as const;

registerDatabaseScene(FILE_ID, {
  firstColumn: COLUMNS.name,
  firstColumnName: text('Name', 'Name'),
  tableName: text('Kunden', 'Customers'),
});

const cell = (row: number, col: string, value: CellValue): PlanStep =>
  op('cell', { row, col, value });

/** Script time one customer takes Mara; Jonas works to the same beat, one row behind. */
const ROW_MS = 4200;
const SETUP_MS = 6200;

function maraSteps(): PlanStep[] {
  const steps: PlanStep[] = [
    status('legt die Kundentabelle an', 'creates the customer table'),
    pause(1400),
    op('rename-column', { key: COLUMNS.name, to: text('Firma', 'Company') }),
    pause(700),
    status('fügt die Spalten hinzu', 'adds the columns'),
    op('column', {
      key: COLUMNS.city,
      name: text('Ort', 'City'),
      type: 'text',
    }),
    pause(800),
    op('column', {
      key: COLUMNS.country,
      name: text('Land', 'Country'),
      type: 'text',
    }),
    pause(800),
    op('column', {
      key: COLUMNS.phone,
      name: text('Telefon', 'Phone'),
      type: 'text',
    }),
    pause(800),
    op('column', {
      key: COLUMNS.employees,
      name: text('Mitarbeitende', 'Employees'),
      type: 'number',
    }),
    pause(800),
    op('column', {
      key: COLUMNS.status,
      name: text('Status', 'Status'),
      type: 'select',
      options: [
        { key: 'new', label: text('Neu', 'New') },
        { key: 'checked', label: text('Geprüft', 'Checked') },
      ],
    }),
    pause(900),
    status('trägt die Kundendaten ein', 'enters the customer data'),
  ];
  CUSTOMERS.forEach((customer, index) => {
    const row = index + 1;
    steps.push(
      op('row', { row }),
      pause(350),
      cell(row, COLUMNS.name, { text: same(customer.company) }),
      pause(550),
      cell(row, COLUMNS.city, { text: same(customer.city) }),
      pause(550),
      cell(row, COLUMNS.country, { text: customer.country }),
      pause(550),
      cell(row, COLUMNS.phone, { text: same(customer.phone) }),
      pause(550),
      cell(row, COLUMNS.employees, { number: customer.employees }),
      pause(550),
      cell(row, COLUMNS.status, { option: 'new' }),
      pause(ROW_MS - 3650)
    );
  });
  steps.push(pause(1500));
  return steps;
}

function jonasSteps(): PlanStep[] {
  const steps: PlanStep[] = [
    status('schaut die Werte durch', 'looks through the values'),
  ];
  CUSTOMERS.forEach((customer, index) => {
    const row = index + 1;
    let spent = 0;
    const fix = (col: string, value: string) => {
      steps.push(cell(row, col, { text: same(value) }), pause(650));
      spent += 650;
    };
    steps.push(status(`bereinigt Zeile ${row}`, `normalises row ${row}`));
    if (customer.fix.company) fix(COLUMNS.name, customer.fix.company);
    if (customer.fix.city) fix(COLUMNS.city, customer.fix.city);
    fix(COLUMNS.country, customer.fix.country);
    fix(COLUMNS.phone, customer.fix.phone);
    steps.push(cell(row, COLUMNS.status, { option: 'checked' }));
    steps.push(pause(Math.max(300, ROW_MS - spent)));
  });
  steps.push(
    status('alle Zeilen sind einheitlich', 'every row is consistent'),
    pause(1500)
  );
  return steps;
}

export const DATABASE_CUSTOMERS: LiveScene = {
  id: 'database-customers',
  kind: 'database',
  titleKey: 'demoLiveRecords.sceneDatabaseCustomersTitle',
  descriptionKey: 'demoLiveRecords.sceneDatabaseCustomersDescription',
  agents: [
    { id: 'mara', name: 'Mara', color: 'blue', role: 'analyst' },
    { id: 'jonas', name: 'Jonas', color: 'orange', role: 'editor' },
  ],
  parallel: true,
  minAgents: 1,
  file: {
    id: FILE_ID,
    fileType: 'database',
    name: { de: 'Kundenliste – Pilot', en: 'Customer list – pilot' },
    created: true,
    route: ({ touch }) =>
      touch ? `/database/${FILE_ID}` : `/drive/database/${FILE_ID}`,
  },
  timelines: [
    { agent: 'mara', steps: maraSteps() },
    // One row behind Mara: her first row is complete when his work starts.
    { agent: 'jonas', startDelayMs: SETUP_MS + ROW_MS, steps: jonasSteps() },
  ],
};

registerLiveScene(DATABASE_CUSTOMERS);
