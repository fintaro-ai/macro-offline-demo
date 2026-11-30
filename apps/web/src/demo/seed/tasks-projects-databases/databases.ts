/**
 * Databases of Alpenblick: Bewerbungen (People), Lieferanten (Finance) and the
 * Release-Checkliste (Product), each with typed columns, table, board and
 * timeline views, and realistic rows in German and English.
 */
import {
  type ColumnSpec,
  DATA_TYPES,
  type DatabaseRow,
  type DbColumnRow,
  type DbRowRow,
  type DbTableRow,
  type DbViewRow,
  seedPosition,
} from '../../handlers/tasks-projects-databases/databases-model';
import { dayAt, TPD } from '../../handlers/tasks-projects-databases/model';
import {
  type DefinitionRow,
  type OptionRow,
  type PropertyValue,
  type PropsRow,
  V,
  assignmentId,
} from '../../handlers/tasks-projects-databases/properties';
import type { DemoWorld } from '../../store/types';
import type { DemoSeedContext } from '../registry';
import type { DemoText } from '../world';
import { DEMO_PEOPLE } from '../world';

type Cell =
  | string
  | number
  | boolean
  | DemoText
  | { date: number }
  | { range: [number, number] }
  | { opt: string | string[] }
  | { person: string | string[] }
  | { link: string }
  | null
  | undefined;

export type ColSpec = {
  key: string;
  name: DemoText;
  type: ColumnSpec['type'];
  options?: { key: string; label: DemoText; color?: string }[];
};

export type ViewSpec = {
  key: string;
  name: DemoText;
  kind: 'table' | 'board' | 'timeline';
  groupBy?: string;
  range?: string;
  title?: string;
  cardFields?: string[];
  columns?: string[];
  sort?: { column: string; direction: 'ascending' | 'descending' }[];
  filter?: { column: string; options: string[] };
};

export type TableSpec = {
  key: string;
  name: DemoText;
  columns: ColSpec[];
  rows: Record<string, Cell>[];
  views: ViewSpec[];
};

export type DbSpec = {
  key: string;
  name: DemoText;
  owner: string;
  created: number;
  teamAccess?: 'view' | 'comment' | 'edit';
  appearance?: { icon: { kind: 'emoji'; value: string }; color: string };
  tables: TableSpec[];
};

function personId(key: string) {
  return DEMO_PEOPLE.find((person) => person.key === key)?.userId ?? DEMO_PEOPLE[0]!.userId;
}

function isText(value: unknown): value is DemoText {
  return typeof value === 'object' && value !== null && 'de' in value && 'en' in value;
}

type Ids = { db: string; table: (key: string) => string; column: (table: string, key: string) => string; definition: (table: string, key: string) => string; option: (table: string, column: string, key: string) => string; view: (table: string, key: string) => string; row: (table: string, index: number) => string };

export function databaseIds(ctx: DemoSeedContext, dbKey: string): Ids {
  const base = `tpd:db:${dbKey}`;
  return {
    db: ctx.ids.uuid(base),
    table: (key) => ctx.ids.uuid(`${base}:table:${key}`),
    column: (table, key) => ctx.ids.uuid(`${base}:${table}:column:${key}`),
    definition: (table, key) => ctx.ids.uuid(`${base}:${table}:definition:${key}`),
    option: (table, column, key) => ctx.ids.uuid(`${base}:${table}:${column}:option:${key}`),
    view: (table, key) => ctx.ids.uuid(`${base}:${table}:view:${key}`),
    row: (table, index) => ctx.ids.uuid(`${base}:${table}:row:${index}`),
  };
}

/** Writes one database spec into the world's tables. */
export function writeDatabase(world: DemoWorld, ctx: DemoSeedContext, spec: DbSpec): Ids {
  const ids = databaseIds(ctx, spec.key);
  const tables = world.tables as Record<string, Record<string, unknown>>;
  const databases = (tables[TPD.databases] ??= {}) as Record<string, DatabaseRow>;
  const dbTables = (tables[TPD.dbTables] ??= {}) as Record<string, DbTableRow>;
  const columns = (tables[TPD.dbColumns] ??= {}) as Record<string, DbColumnRow>;
  const views = (tables[TPD.dbViews] ??= {}) as Record<string, DbViewRow>;
  const rows = (tables[TPD.dbRows] ??= {}) as Record<string, DbRowRow>;
  const definitions = (tables[TPD.definitions] ??= {}) as Record<string, DefinitionRow>;
  const options = (tables[TPD.options] ??= {}) as Record<string, OptionRow>;
  const props = (tables[TPD.props] ??= {}) as Record<string, PropsRow>;
  const created = ctx.at({ days: spec.created });
  const owner = personId(spec.owner);

  databases[ids.db] = {
    id: ids.db,
    name: ctx.text(spec.name),
    ownerId: owner,
    createdAt: created,
    updatedAt: ctx.at({ hours: -3 - (spec.key.length % 5) }),
    trashedAt: null,
    projectId: null,
    appearance: spec.appearance ?? null,
    tableIds: spec.tables.map((table) => ids.table(table.key)),
    teamAccess: spec.teamAccess ?? 'edit',
  };

  spec.tables.forEach((table, tableIndex) => {
    const tableId = ids.table(table.key);
    dbTables[tableId] = {
      id: tableId,
      databaseId: ids.db,
      name: ctx.text(table.name),
      position: seedPosition(tableIndex),
      version: 1,
    };
    const columnIds = new Map<string, string>();
    const definitionIds = new Map<string, string>();
    table.columns.forEach((column, columnIndex) => {
      const columnId = ids.column(table.key, column.key);
      const definitionId = ids.definition(table.key, column.key);
      columnIds.set(column.key, columnId);
      definitionIds.set(column.key, definitionId);
      const type = DATA_TYPES[column.type];
      definitions[definitionId] = {
        id: definitionId,
        scope: 'DATABASE',
        principalId: ids.db,
        displayName: ctx.text(column.name),
        dataType: type.dataType,
        isMultiSelect: type.multi,
        specificEntityType: type.entity,
        isSystem: false,
        isMetadata: false,
        createdAt: created,
        updatedAt: created,
      };
      column.options?.forEach((option, displayOrder) => {
        const optionId = ids.option(table.key, column.key, option.key);
        options[optionId] = {
          id: optionId,
          propertyDefinitionId: definitionId,
          displayOrder,
          value: { string: ctx.text(option.label) },
          color: option.color ?? null,
          createdAt: created,
          updatedAt: created,
        };
      });
      columns[columnId] = {
        id: columnId,
        tableId,
        databaseId: ids.db,
        definitionId,
        position: seedPosition(columnIndex),
        config: column.type === 'percentage' ? { kind: 'percentage' } : null,
        displayName: null,
        inferType: false,
      };
    });

    const typeOf = new Map(table.columns.map((column) => [column.key, column]));
    table.rows.forEach((cells, rowIndex) => {
      const rowId = ids.row(table.key, rowIndex);
      const rowCreated = ctx.at({ days: spec.created + Math.min(rowIndex * 2, -spec.created - 1), hours: rowIndex % 7 });
      rows[rowId] = {
        id: rowId,
        tableId,
        databaseId: ids.db,
        position: seedPosition(rowIndex),
        ownerId: owner,
        creatorId: owner,
        createdAt: rowCreated,
        updatedAt: ctx.at({ days: -(rowIndex % 9), hours: -(rowIndex % 11) }),
      };
      const row: PropsRow = { id: rowId, entityType: 'DATABASE_ROW', values: {} };
      for (const [key, cell] of Object.entries(cells)) {
        const column = typeOf.get(key);
        if (!column || cell === null || cell === undefined) continue;
        const definitionId = definitionIds.get(key)!;
        const value = toValue(ctx, ids, table.key, column, cell);
        if (value) row.values[definitionId] = { aid: assignmentId(rowId, definitionId), value };
      }
      props[rowId] = row;
    });

    table.views.forEach((view, viewIndex) => {
      const viewId = ids.view(table.key, view.key);
      const col = (key: string | undefined) => (key ? columnIds.get(key) ?? null : null);
      const first = columnIds.get(table.columns[0]!.key)!;
      let layout: Record<string, unknown>;
      if (view.kind === 'board') {
        const group = typeOf.get(view.groupBy!)!;
        layout = {
          kind: 'board',
          groupBy: col(view.groupBy),
          title: col(view.title) ?? first,
          lanes: (group.options ?? []).map((option) => ({
            key: { kind: 'option', id: ids.option(table.key, group.key, option.key) },
          })),
          cardFields: (view.cardFields ?? []).map((key) => col(key)).filter(Boolean),
          hideEmptyLanes: false,
        };
      } else if (view.kind === 'timeline') {
        layout = {
          kind: 'timeline',
          range: col(view.range),
          title: col(view.title) ?? first,
          groupBy: col(view.groupBy),
          barFields: (view.cardFields ?? []).map((key) => col(key)).filter(Boolean),
          colorBy: col(view.groupBy),
        };
      } else {
        layout = {
          kind: 'table',
          columns: (view.columns ?? table.columns.map((column) => column.key)).map((key) => ({ column: col(key), width: null })),
        };
      }
      const filter = view.filter
        ? {
            conjunction: 'and',
            conditions: [
              {
                kind: 'condition',
                column: col(view.filter.column),
                test: {
                  kind: 'options',
                  operator: 'isAnyOf',
                  options: view.filter.options.map((key) => ids.option(table.key, view.filter!.column, key)),
                },
              },
            ],
          }
        : null;
      views[viewId] = {
        id: viewId,
        databaseId: ids.db,
        tableId,
        name: ctx.text(view.name),
        position: seedPosition(viewIndex),
        query: {
          filter,
          sort: (view.sort ?? []).map((key) => ({ column: col(key.column)!, direction: key.direction })),
        },
        layout,
        createdAt: created,
        updatedAt: created,
        positions: [],
      };
    });
  });
  return ids;
}

function toValue(ctx: DemoSeedContext, ids: Ids, table: string, column: ColSpec, cell: Cell): PropertyValue | null {
  if (cell === null || cell === undefined) return null;
  if (typeof cell === 'string') return column.type === 'link' ? V.links(cell) : V.string(cell);
  if (typeof cell === 'number') return V.number(cell);
  if (typeof cell === 'boolean') return V.boolean(cell);
  if (isText(cell)) return V.string(ctx.text(cell));
  if ('date' in cell) return V.date(dayAt(ctx.now, cell.date));
  if ('range' in cell) return V.range(dayAt(ctx.now, cell.range[0]), dayAt(ctx.now, cell.range[1]));
  if ('opt' in cell) {
    const keys = Array.isArray(cell.opt) ? cell.opt : [cell.opt];
    return V.select(...keys.map((key) => ids.option(table, column.key, key)));
  }
  if ('person' in cell) {
    const keys = Array.isArray(cell.person) ? cell.person : [cell.person];
    return V.refs('USER', ...keys.map(personId));
  }
  if ('link' in cell) return V.links(cell.link);
  return null;
}

const T = (de: string, en: string): DemoText => ({ de, en });
const o = (key: string, de: string, en: string, color?: string) => ({ key, label: T(de, en), color });

// --- Bewerbungen ------------------------------------------------------------------

const POSITIONS = [
  o('dev', 'Senior Developer (Rust/TS)', 'Senior Developer (Rust/TS)', 'blue'),
  o('ae', 'Account Executive München', 'Account Executive Munich', 'green'),
  o('ux', 'UX-Designer:in', 'UX Designer', 'purple'),
  o('data', 'Werkstudent:in Data', 'Working student, data', 'teal'),
  o('csm', 'Customer Success Manager', 'Customer Success Manager', 'orange'),
];
const PHASES = [
  o('eingang', 'Eingang', 'Received', 'gray'),
  o('screening', 'Screening', 'Screening', 'blue'),
  o('interview', 'Interview', 'Interview', 'purple'),
  o('fach', 'Fachgespräch', 'Technical interview', 'indigo'),
  o('angebot', 'Angebot', 'Offer', 'amber'),
  o('zusage', 'Zusage', 'Hired', 'green'),
  o('absage', 'Absage', 'Rejected', 'red'),
];
const SOURCES = [
  o('linkedin', 'LinkedIn', 'LinkedIn', 'blue'),
  o('karriere', 'karriere.at', 'karriere.at', 'orange'),
  o('stepstone', 'StepStone', 'StepStone', 'indigo'),
  o('empfehlung', 'Empfehlung', 'Referral', 'green'),
  o('website', 'Karriereseite', 'Careers page', 'gray'),
];

type Candidate = [string, string, string, string, number, string, number, number | null, number | null, string, DemoText];
const CANDIDATES: Candidate[] = [
  ['Julia Pfeiffer', 'dev', 'fach', 'linkedin', 5, 'Wien', 78000, 31, 2, 'max', T('Starke Rust-Erfahrung, Open-Source-Beiträge.', 'Strong Rust background, open-source contributions.')],
  ['Mehmet Aydın', 'dev', 'interview', 'stepstone', 4, 'Brno (remote)', 72000, 45, 4, 'david', T('Gute Systemkenntnisse, Deutsch B2.', 'Solid systems knowledge, German B2.')],
  ['Laura Hinterberger', 'ux', 'angebot', 'empfehlung', 5, 'Berlin', 64000, 30, null, 'elif', T('Portfolio überzeugt, Barrierefreiheit-Fokus.', 'Convincing portfolio, accessibility focus.')],
  ['Florian Weiß', 'ae', 'screening', 'linkedin', 3, 'München', 70000, 60, 6, 'sophie', T('B2B-SaaS-Vertrieb seit 5 Jahren.', 'Five years of B2B SaaS sales.')],
  ['Sarah Kühnel', 'ae', 'interview', 'karriere', 4, 'München', 68000, 45, 1, 'sophie', T('Kennt Stadtwerke-Ausschreibungen.', 'Knows municipal utility tenders.')],
  ['Niklas Ortner', 'data', 'zusage', 'website', 4, 'Linz', 22000, 14, null, 'felix', T('Startet im Jänner, 20 Std./Woche.', 'Starts in January, 20 h/week.')],
  ['Hannah Leitgeb', 'csm', 'eingang', 'karriere', 0, 'Wien', 52000, 90, null, 'jonas', T('Noch nicht gesichtet.', 'Not reviewed yet.')],
  ['Tom Brückner', 'dev', 'absage', 'linkedin', 2, 'Hamburg', 85000, null, null, 'max', T('Gehaltsvorstellung zu hoch.', 'Salary expectations too high.')],
  ['Selin Demir', 'ux', 'fach', 'linkedin', 4, 'Wien', 58000, 45, 3, 'elif', T('Case Study zum Kundenportal präsentiert.', 'Presented a customer portal case study.')],
  ['Paul Gruber', 'csm', 'screening', 'empfehlung', 3, 'Graz', 50000, 60, 5, 'jonas', T('Empfohlen von Tobias Schmid.', 'Referred by Tobias Schmid.')],
  ['Marie Lechner', 'ae', 'eingang', 'stepstone', 0, 'Stuttgart', 66000, 75, null, 'sophie', T('Bewerbung über StepStone, Lebenslauf vollständig.', 'Applied via StepStone, CV complete.')],
  ['Jakob Wimmer', 'data', 'interview', 'website', 3, 'Linz', 21000, 21, 0, 'felix', T('Masterstudium Data Science, JKU Linz.', 'Data science master’s, JKU Linz.')],
  ['Valentina Rossi', 'dev', 'screening', 'linkedin', 3, 'Wien', 74000, 60, 7, 'david', T('Erfahrung mit Event Sourcing.', 'Event sourcing experience.')],
  ['Benedikt Auer', 'csm', 'absage', 'karriere', 2, 'Wien', 55000, null, null, 'jonas', T('Hat anderes Angebot angenommen.', 'Accepted another offer.')],
  ['Lea Schöberl', 'ux', 'eingang', 'website', 0, 'Berlin', 56000, 60, null, 'elif', T('Initiativbewerbung.', 'Unsolicited application.')],
  ['Dominik Haas', 'ae', 'fach', 'empfehlung', 4, 'München', 72000, 30, 2, 'lena', T('Zweitgespräch mit Lena Hofer.', 'Second interview with Lena Hofer.')],
  ['Ana Kovačević', 'dev', 'eingang', 'stepstone', 0, 'Graz', 69000, 60, null, 'max', T('Frontend-Schwerpunkt (SolidJS).', 'Frontend focus (SolidJS).')],
  ['Moritz Seidl', 'csm', 'interview', 'linkedin', 4, 'Wien', 53000, 30, 8, 'jonas', T('Zuvor im Support eines ERP-Anbieters.', 'Previously in support at an ERP vendor.')],
  ['Isabel Fuchs', 'data', 'screening', 'website', 3, 'Wien', 20000, 30, null, 'felix', T('Kenntnisse in SQL und Python.', 'SQL and Python skills.')],
  ['Stefan Holzer', 'ae', 'absage', 'karriere', 2, 'München', 80000, null, null, 'sophie', T('Kein SaaS-Hintergrund.', 'No SaaS background.')],
  ['Emma Brandl', 'ux', 'screening', 'empfehlung', 4, 'Wien', 60000, 45, 9, 'elif', T('Erfahrung mit Design-Systemen.', 'Design systems experience.')],
  ['Lukas Pichler', 'dev', 'interview', 'website', 4, 'Wien', 71000, 45, 5, 'david', T('Gute Testabdeckung im Probeprojekt.', 'Good test coverage in the trial project.')],
];

const BEWERBUNGEN: DbSpec = {
  key: 'bewerbungen',
  name: T('Bewerbungen', 'Applications'),
  owner: 'miriam',
  created: -120,
  appearance: { icon: { kind: 'emoji', value: '🧑‍💼' }, color: 'purple' },
  tables: [
    {
      key: 'kandidaten',
      name: T('Bewerbungen', 'Applications'),
      columns: [
        { key: 'name', name: T('Name', 'Name'), type: 'text' },
        { key: 'position', name: T('Stelle', 'Position'), type: 'select', options: POSITIONS },
        { key: 'phase', name: T('Phase', 'Stage'), type: 'select', options: PHASES },
        { key: 'bewertung', name: T('Bewertung (1–5)', 'Rating (1–5)'), type: 'number' },
        { key: 'quelle', name: T('Quelle', 'Source'), type: 'select', options: SOURCES },
        { key: 'ort', name: T('Wohnort', 'Location'), type: 'text' },
        { key: 'gehalt', name: T('Gehaltswunsch (€/Jahr)', 'Salary expectation (€/year)'), type: 'number' },
        { key: 'verfuegbar', name: T('Verfügbar ab', 'Available from'), type: 'date' },
        { key: 'termin', name: T('Nächster Termin', 'Next appointment'), type: 'date' },
        { key: 'verantwortlich', name: T('Verantwortlich', 'Owner'), type: 'person' },
        { key: 'notizen', name: T('Notizen', 'Notes'), type: 'text' },
      ],
      rows: CANDIDATES.map(([name, position, phase, source, rating, location, salary, available, appointment, owner, note]) => ({
        name,
        position: { opt: position },
        phase: { opt: phase },
        bewertung: rating || null,
        quelle: { opt: source },
        ort: location,
        gehalt: salary,
        verfuegbar: available === null ? null : { date: available },
        termin: appointment === null ? null : { date: appointment },
        verantwortlich: { person: owner },
        notizen: note,
      })),
      views: [
        { key: 'pipeline', name: T('Pipeline', 'Pipeline'), kind: 'board', groupBy: 'phase', cardFields: ['position', 'bewertung', 'verantwortlich'] },
        { key: 'alle', name: T('Alle Bewerbungen', 'All applications'), kind: 'table', sort: [{ column: 'bewertung', direction: 'descending' }] },
        { key: 'interviews', name: T('Interviews', 'Interviews'), kind: 'table', filter: { column: 'phase', options: ['interview', 'fach'] }, sort: [{ column: 'termin', direction: 'ascending' }] },
      ],
    },
    {
      key: 'stellen',
      name: T('Offene Stellen', 'Open positions'),
      columns: [
        { key: 'titel', name: T('Stelle', 'Position'), type: 'text' },
        { key: 'team', name: T('Team', 'Team'), type: 'select', options: [o('produkt', 'Produkt & Entwicklung', 'Product & Engineering', 'blue'), o('vertrieb', 'Vertrieb', 'Sales', 'green'), o('cs', 'Customer Success', 'Customer Success', 'orange')] },
        { key: 'standort', name: T('Standort', 'Location'), type: 'select', options: [o('wien', 'Wien', 'Vienna'), o('muenchen', 'München', 'Munich'), o('berlin', 'Berlin', 'Berlin'), o('remote', 'Remote', 'Remote')] },
        { key: 'status', name: T('Status', 'Status'), type: 'select', options: [o('offen', 'Offen', 'Open', 'green'), o('besetzt', 'Besetzt', 'Filled', 'gray'), o('pausiert', 'Pausiert', 'Paused', 'amber')] },
        { key: 'budget', name: T('Jahresbudget (€)', 'Annual budget (€)'), type: 'number' },
        { key: 'ausschreibung', name: T('Ausgeschrieben am', 'Posted on'), type: 'date' },
        { key: 'lead', name: T('Hiring Lead', 'Hiring lead'), type: 'person' },
      ],
      rows: [
        { titel: T('Senior Developer (Rust/TS)', 'Senior Developer (Rust/TS)'), team: { opt: 'produkt' }, standort: { opt: 'remote' }, status: { opt: 'offen' }, budget: 80000, ausschreibung: { date: -42 }, lead: { person: 'max' } },
        { titel: T('Account Executive München', 'Account Executive Munich'), team: { opt: 'vertrieb' }, standort: { opt: 'muenchen' }, status: { opt: 'offen' }, budget: 72000, ausschreibung: { date: -30 }, lead: { person: 'sophie' } },
        { titel: T('UX-Designer:in', 'UX Designer'), team: { opt: 'produkt' }, standort: { opt: 'berlin' }, status: { opt: 'offen' }, budget: 62000, ausschreibung: { date: -50 }, lead: { person: 'elif' } },
        { titel: T('Werkstudent:in Data', 'Working student, data'), team: { opt: 'produkt' }, standort: { opt: 'wien' }, status: { opt: 'besetzt' }, budget: 22000, ausschreibung: { date: -70 }, lead: { person: 'felix' } },
        { titel: T('Customer Success Manager', 'Customer Success Manager'), team: { opt: 'cs' }, standort: { opt: 'wien' }, status: { opt: 'offen' }, budget: 56000, ausschreibung: { date: -21 }, lead: { person: 'jonas' } },
        { titel: T('Support Engineer Graz', 'Support Engineer Graz'), team: { opt: 'cs' }, standort: { opt: 'remote' }, status: { opt: 'pausiert' }, budget: 50000, ausschreibung: { date: -95 }, lead: { person: 'tobias' } },
      ],
      views: [{ key: 'alle', name: T('Alle Stellen', 'All positions'), kind: 'table' }],
    },
  ],
};

// --- Lieferanten -----------------------------------------------------------------

const CATEGORIES = [
  o('hosting', 'Hosting & Rechenzentrum', 'Hosting & data center', 'blue'),
  o('hardware', 'Hardware', 'Hardware', 'gray'),
  o('software', 'Software & Lizenzen', 'Software & licenses', 'purple'),
  o('beratung', 'Beratung & Recht', 'Consulting & legal', 'amber'),
  o('buero', 'Büro & Facility', 'Office & facilities', 'green'),
  o('telko', 'Telekommunikation', 'Telecommunications', 'teal'),
  o('marketing', 'Marketing & Druck', 'Marketing & print', 'pink'),
];
const COUNTRIES = [o('at', 'Österreich', 'Austria', 'red'), o('de', 'Deutschland', 'Germany', 'amber'), o('ch', 'Schweiz', 'Switzerland', 'tomato'), o('nl', 'Niederlande', 'Netherlands', 'orange')];
const RATINGS = [o('a', 'A – strategisch', 'A – strategic', 'green'), o('b', 'B – wichtig', 'B – important', 'blue'), o('c', 'C – Standard', 'C – standard', 'gray')];

type Supplier = [string, string, string, string, number, number, string, boolean, boolean, string, string, [number, number]];
const SUPPLIERS: Supplier[] = [
  ['Rechenzentrum Süd GmbH', 'hosting', 'de', 'Andreas Wolf', 214, 86400, 'https://rechenzentrum-sued.example', true, true, 'a', 'max', [-760, 340]],
  ['Kanzlei Pichler & Partner', 'beratung', 'at', 'Dr. Eva Pichler', 120, 18500, 'https://pichler-partner.example', false, true, 'a', 'lena', [-400, 330]],
  ['Moser Steuerberatung', 'beratung', 'at', 'Christine Moser', 395, 22800, 'https://moser-steuer.example', false, true, 'a', 'anna', [-1100, 395]],
  ['Alpen-IT Hardware GmbH', 'hardware', 'at', 'Michael Stadler', 45, 31200, 'https://alpen-it.example', false, false, 'b', 'felix', [-320, 45]],
  ['Bürowelt Wien KG', 'buero', 'at', 'Sandra Eder', 160, 9600, 'https://buerowelt.example', false, false, 'c', 'anna', [-560, 160]],
  ['NordCloud Mail B.V.', 'software', 'nl', 'Pieter de Vries', 62, 14400, 'https://nordcloud-mail.example', true, true, 'b', 'tobias', [-300, 62]],
  ['Grazer Prüfwerk Sicherheitsberatung', 'beratung', 'at', 'Ing. Robert Kainz', 30, 24000, 'https://pruefwerk.example', true, true, 'b', 'max', [-90, 30]],
  ['Linzer Druckhaus GmbH', 'marketing', 'at', 'Petra Mairhofer', 200, 7800, 'https://linzer-druckhaus.example', false, false, 'c', 'katharina', [-200, 200]],
  ['Bodensee Telekom AG', 'telko', 'ch', 'Urs Meier', 275, 11400, 'https://bodensee-telekom.example', true, true, 'b', 'felix', [-820, 275]],
  ['Kontor Design Studio', 'marketing', 'de', 'Jana Kröger', 90, 16800, 'https://kontor-design.example', false, false, 'c', 'katharina', [-270, 90]],
  ['Tresorline Backup GmbH', 'hosting', 'de', 'Matthias Böhm', 18, 12000, 'https://tresorline.example', true, true, 'a', 'max', [-347, 18]],
  ['Schreibwerk Lizenzen GmbH', 'software', 'de', 'Nina Albrecht', 250, 27600, 'https://schreibwerk.example', true, true, 'b', 'anna', [-480, 250]],
  ['Kaffee & Co. Bürodienst', 'buero', 'at', 'Ali Yıldız', 9, 4200, 'https://kaffee-buero.example', false, false, 'c', 'miriam', [-356, 9]],
  ['Messebau Hannover-Wien', 'marketing', 'de', 'Frank Köhler', 140, 38000, 'https://messebau-hw.example', false, false, 'b', 'katharina', [-35, 140]],
  ['Datenschutz Kompass GmbH', 'beratung', 'de', 'Dr. Lisa Engel', 75, 9900, 'https://datenschutz-kompass.example', true, true, 'b', 'lena', [-290, 75]],
  ['Zirbenholz Möbelmanufaktur', 'buero', 'at', 'Georg Zangerl', -12, 5600, 'https://zirbenholz.example', false, false, 'c', 'miriam', [-377, -12]],
];

const LIEFERANTEN: DbSpec = {
  key: 'lieferanten',
  name: T('Lieferanten', 'Suppliers'),
  owner: 'anna',
  created: -300,
  appearance: { icon: { kind: 'emoji', value: '🚚' }, color: 'green' },
  tables: [
    {
      key: 'lieferanten',
      name: T('Lieferanten', 'Suppliers'),
      columns: [
        { key: 'name', name: T('Lieferant', 'Supplier'), type: 'text' },
        { key: 'kategorie', name: T('Kategorie', 'Category'), type: 'select', options: CATEGORIES },
        { key: 'land', name: T('Land', 'Country'), type: 'select', options: COUNTRIES },
        { key: 'kontakt', name: T('Ansprechpartner', 'Contact'), type: 'text' },
        { key: 'ende', name: T('Vertragsende', 'Contract end'), type: 'date' },
        { key: 'volumen', name: T('Jahresvolumen (€)', 'Annual volume (€)'), type: 'number' },
        { key: 'website', name: T('Website', 'Website'), type: 'link' },
        { key: 'iso', name: T('ISO 27001', 'ISO 27001'), type: 'boolean' },
        { key: 'avv', name: T('AVV vorhanden', 'DPA in place'), type: 'boolean' },
        { key: 'einstufung', name: T('Einstufung', 'Tier'), type: 'select', options: RATINGS },
        { key: 'verantwortlich', name: T('Verantwortlich', 'Owner'), type: 'person' },
        { key: 'laufzeit', name: T('Vertragslaufzeit', 'Contract term'), type: 'date_range' },
      ],
      rows: SUPPLIERS.map(([name, category, country, contact, end, volume, website, iso, avv, tier, owner, term]) => ({
        name,
        kategorie: { opt: category },
        land: { opt: country },
        kontakt: contact,
        ende: { date: end },
        volumen: volume,
        website: { link: website },
        iso,
        avv,
        einstufung: { opt: tier },
        verantwortlich: { person: owner },
        laufzeit: { range: term },
      })),
      views: [
        { key: 'alle', name: T('Alle Lieferanten', 'All suppliers'), kind: 'table', sort: [{ column: 'volumen', direction: 'descending' }] },
        { key: 'kategorien', name: T('Nach Kategorie', 'By category'), kind: 'board', groupBy: 'kategorie', cardFields: ['land', 'volumen', 'ende'] },
        { key: 'laufzeiten', name: T('Vertragslaufzeiten', 'Contract terms'), kind: 'timeline', range: 'laufzeit', groupBy: 'kategorie' },
        { key: 'avv', name: T('AVV-Prüfung (DSGVO)', 'DPA review (GDPR)'), kind: 'table', columns: ['name', 'kategorie', 'avv', 'iso', 'verantwortlich', 'ende'] },
      ],
    },
  ],
};

// --- Release-Checkliste ------------------------------------------------------------

const AREAS = [o('backend', 'Backend', 'Backend', 'blue'), o('apps', 'Apps (iOS/Android)', 'Apps (iOS/Android)', 'purple'), o('web', 'Web', 'Web', 'indigo'), o('doku', 'Dokumentation', 'Documentation', 'gray'), o('infra', 'Infrastruktur', 'Infrastructure', 'teal'), o('compliance', 'Compliance', 'Compliance', 'orange')];
const CHECK_STATES = [o('offen', 'Offen', 'Open', 'gray'), o('arbeit', 'In Arbeit', 'In progress', 'blue'), o('erledigt', 'Erledigt', 'Done', 'green'), o('blockiert', 'Blockiert', 'Blocked', 'red')];
const RELEASES = [o('423', '4.2.3 (Hotfix)', '4.2.3 (hotfix)', 'amber'), o('43', '4.3 „Gletscher“', '4.3 “Glacier”', 'blue')];

type Check = [DemoText, string, string, string, number, string, boolean, [number, number]];
const CHECKS: Check[] = [
  [T('Feature Freeze kommunizieren', 'Announce the feature freeze'), 'doku', 'offen', 'max', 16, '43', false, [14, 16]],
  [T('Datenbankmigrationen auf Staging einspielen', 'Apply database migrations on staging'), 'backend', 'arbeit', 'david', 5, '43', true, [1, 5]],
  [T('Offline-Sync: Lasttest mit 500 Geräten', 'Offline sync: load test with 500 devices'), 'apps', 'offen', 'felix', 18, '43', true, [12, 18]],
  [T('SSO: Testlogin mit Entra-ID-Mandant Hofmann', 'SSO: test login with the Hofmann Entra ID tenant'), 'backend', 'blockiert', 'max', 7, '43', true, [3, 7]],
  [T('Audit-Log-Export: Datenschutzprüfung', 'Audit log export: privacy review'), 'compliance', 'arbeit', 'anna', 6, '43', true, [2, 6]],
  [T('App-Store-Screenshots aktualisieren', 'Update the app store screenshots'), 'apps', 'offen', 'elif', 30, '43', false, [26, 30]],
  [T('Release Notes DE/EN freigeben', 'Approve the DE/EN release notes'), 'doku', 'offen', 'lukas', 44, '43', false, [40, 44]],
  [T('Rollback-Plan dokumentieren', 'Document the rollback plan'), 'infra', 'offen', 'tobias', 35, '43', true, [30, 35]],
  [T('Monitoring-Alarme für Sync-Fehler', 'Monitoring alerts for sync errors'), 'infra', 'arbeit', 'felix', 10, '43', false, [4, 10]],
  [T('Barrierefreiheit Web-Client prüfen', 'Check web client accessibility'), 'web', 'arbeit', 'elif', 12, '43', false, [5, 12]],
  [T('Penetrationstest-Befunde schließen', 'Close penetration test findings'), 'compliance', 'erledigt', 'max', -4, '43', true, [-14, -4]],
  [T('Kundeninformation Wartungsfenster', 'Customer notice for the maintenance window'), 'doku', 'offen', 'jonas', 40, '43', false, [38, 40]],
  [T('Hotfix: Login-Schleife in Safari', 'Hotfix: login loop in Safari'), 'web', 'arbeit', 'david', 1, '423', true, [-2, 1]],
  [T('Hotfix: Zeitzone bei Nachteinsätzen', 'Hotfix: time zone for night jobs'), 'backend', 'erledigt', 'david', -1, '423', true, [-5, -1]],
  [T('Hotfix 4.2.3 auf Produktion ausrollen', 'Roll out hotfix 4.2.3 to production'), 'infra', 'offen', 'tobias', 2, '423', true, [2, 2]],
  [T('Smoke-Tests nach Hotfix', 'Smoke tests after the hotfix'), 'web', 'offen', 'tobias', 3, '423', false, [3, 3]],
  [T('Backup vor Migration verifizieren', 'Verify the backup before migrating'), 'infra', 'erledigt', 'felix', -2, '43', true, [-3, -2]],
  [T('Übersetzungen Techniker-App vervollständigen', 'Complete the technician app translations'), 'apps', 'arbeit', 'lukas', 15, '43', false, [8, 15]],
  [T('Supportteam schulen (neue Funktionen)', 'Train the support team (new features)'), 'doku', 'offen', 'tobias', 42, '43', false, [41, 42]],
  [T('Lizenzmodell Offline-Modus im Billing', 'Offline mode license model in billing'), 'backend', 'offen', 'anna', 25, '43', false, [20, 25]],
];

const RELEASE_CHECKLISTE: DbSpec = {
  key: 'release',
  name: T('Release-Checkliste', 'Release checklist'),
  owner: 'max',
  created: -35,
  appearance: { icon: { kind: 'emoji', value: '✅' }, color: 'blue' },
  tables: [
    {
      key: 'checkliste',
      name: T('Checkliste', 'Checklist'),
      columns: [
        { key: 'punkt', name: T('Prüfpunkt', 'Check'), type: 'text' },
        { key: 'bereich', name: T('Bereich', 'Area'), type: 'select', options: AREAS },
        { key: 'status', name: T('Status', 'Status'), type: 'select', options: CHECK_STATES },
        { key: 'verantwortlich', name: T('Verantwortlich', 'Owner'), type: 'person' },
        { key: 'faellig', name: T('Fällig', 'Due'), type: 'date' },
        { key: 'release', name: T('Release', 'Release'), type: 'select', options: RELEASES },
        { key: 'kritisch', name: T('Release-kritisch', 'Release-critical'), type: 'boolean' },
        { key: 'zeitraum', name: T('Zeitraum', 'Period'), type: 'date_range' },
      ],
      rows: CHECKS.map(([check, area, state, owner, due, release, critical, period]) => ({
        punkt: check,
        bereich: { opt: area },
        status: { opt: state },
        verantwortlich: { person: owner },
        faellig: { date: due },
        release: { opt: release },
        kritisch: critical,
        zeitraum: { range: period },
      })),
      views: [
        { key: 'board', name: T('Status-Board', 'Status board'), kind: 'board', groupBy: 'status', cardFields: ['bereich', 'verantwortlich', 'faellig'] },
        { key: 'liste', name: T('Checkliste', 'Checklist'), kind: 'table', sort: [{ column: 'faellig', direction: 'ascending' }] },
        { key: 'zeitplan', name: T('Zeitplan', 'Schedule'), kind: 'timeline', range: 'zeitraum', groupBy: 'bereich' },
        { key: 'kritisch', name: T('Kritisch', 'Critical'), kind: 'table', filter: { column: 'status', options: ['offen', 'arbeit', 'blockiert'] }, columns: ['punkt', 'status', 'verantwortlich', 'faellig', 'kritisch'] },
      ],
    },
  ],
};

export const DATABASE_SPECS = [BEWERBUNGEN, LIEFERANTEN, RELEASE_CHECKLISTE];

export function seedDatabases(world: DemoWorld, ctx: DemoSeedContext): void {
  for (const spec of DATABASE_SPECS) writeDatabase(world, ctx, spec);
}
