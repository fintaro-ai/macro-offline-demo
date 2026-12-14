/**
 * Who a Macro user is in the workspace: tenant, person id, role,
 * department, title, data areas and default rights groups. Production gets
 * this from SyncLogin (spec: identity); until then an admin seeds the
 * SQLite tables (`bun run seed-people`). A Macro user without an entry is an
 * employee without a department, as in the demo.
 */
import type { Database } from 'bun:sqlite';
import { z } from 'zod';

export const ROLLEN = [
  'it-admin',
  'mitarbeiter',
  'hr',
  'ausscheidend',
] as const;

export const DIRECTORY_ENTRY = z.object({
  macroUserId: z.string().min(1),
  tenant: z.string().min(1),
  personId: z.string().min(1),
  name: z.string().nullable(),
  vorname: z.string().nullable(),
  titel: z.string(),
  abteilung: z.string(),
  rolle: z.enum(ROLLEN),
  /** Data areas (departments, projects, `alle`). */
  gruppen: z.array(z.string()),
  /** Rights groups until the IT saves a rights state. */
  rechtegruppen: z.array(z.string()),
  farbe: z.string(),
});

export type DirectoryEntry = z.infer<typeof DIRECTORY_ENTRY>;

export const DATA_AREA = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  art: z.enum(['abteilung', 'projekt']),
});

export type DataArea = z.infer<typeof DATA_AREA>;

/** The identity port; a SyncLogin adapter replaces the SQLite one. */
export interface PersonDirectory {
  byMacroUser(macroUserId: string): DirectoryEntry | null;
  byPersonId(tenant: string, personId: string): DirectoryEntry | null;
  dataAreas(tenant: string): DataArea[];
}

export const DEFAULT_TENANT = 'default';
const DEFAULT_FARBE = '#3e4859';

/** The entry of a Macro user nobody mapped yet. */
export function unmappedEntry(
  macroUserId: string,
  name: string | null
): DirectoryEntry {
  return {
    macroUserId,
    tenant: DEFAULT_TENANT,
    personId: macroUserId,
    name,
    vorname: null,
    titel: 'Mitarbeiter:in',
    abteilung: '',
    rolle: 'mitarbeiter',
    gruppen: ['alle'],
    rechtegruppen: ['mitarbeitende'],
    farbe: DEFAULT_FARBE,
  };
}

const ROW = z.object({
  macro_user_id: z.string(),
  tenant: z.string(),
  person_id: z.string(),
  name: z.string().nullable(),
  vorname: z.string().nullable(),
  titel: z.string(),
  abteilung: z.string(),
  rolle: z.enum(ROLLEN),
  gruppen: z.string(),
  rechtegruppen: z.string(),
  farbe: z.string(),
});

const STRING_LIST = z.array(z.string());

function fromRow(raw: unknown): DirectoryEntry {
  const row = ROW.parse(raw);
  return {
    macroUserId: row.macro_user_id,
    tenant: row.tenant,
    personId: row.person_id,
    name: row.name,
    vorname: row.vorname,
    titel: row.titel,
    abteilung: row.abteilung,
    rolle: row.rolle,
    gruppen: STRING_LIST.parse(JSON.parse(row.gruppen)),
    rechtegruppen: STRING_LIST.parse(JSON.parse(row.rechtegruppen)),
    farbe: row.farbe,
  };
}

export class SqlitePersonDirectory implements PersonDirectory {
  constructor(private readonly db: Database) {}

  byMacroUser(macroUserId: string): DirectoryEntry | null {
    const row = this.db
      .query('SELECT * FROM people WHERE macro_user_id = ?')
      .get(macroUserId);
    return row ? fromRow(row) : null;
  }

  byPersonId(tenant: string, personId: string): DirectoryEntry | null {
    const row = this.db
      .query('SELECT * FROM people WHERE tenant = ? AND person_id = ?')
      .get(tenant, personId);
    return row ? fromRow(row) : null;
  }

  dataAreas(tenant: string): DataArea[] {
    return this.db
      .query(
        'SELECT id, label, art FROM data_areas WHERE tenant = ? ORDER BY id'
      )
      .all(tenant)
      .map((row) => DATA_AREA.parse(row));
  }

  /** Admin seeding: inserts or replaces one person. */
  upsertPerson(entry: DirectoryEntry): void {
    this.db.run(
      `INSERT INTO people (macro_user_id, tenant, person_id, name, vorname, titel, abteilung, rolle, gruppen, rechtegruppen, farbe)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (macro_user_id) DO UPDATE SET
         tenant = excluded.tenant, person_id = excluded.person_id, name = excluded.name,
         vorname = excluded.vorname, titel = excluded.titel, abteilung = excluded.abteilung,
         rolle = excluded.rolle, gruppen = excluded.gruppen,
         rechtegruppen = excluded.rechtegruppen, farbe = excluded.farbe`,
      [
        entry.macroUserId,
        entry.tenant,
        entry.personId,
        entry.name,
        entry.vorname,
        entry.titel,
        entry.abteilung,
        entry.rolle,
        JSON.stringify(entry.gruppen),
        JSON.stringify(entry.rechtegruppen),
        entry.farbe,
      ]
    );
  }

  /** Admin seeding: inserts or replaces one data area. */
  upsertDataArea(tenant: string, area: DataArea): void {
    this.db.run(
      `INSERT INTO data_areas (tenant, id, label, art) VALUES (?, ?, ?, ?)
       ON CONFLICT (tenant, id) DO UPDATE SET label = excluded.label, art = excluded.art`,
      [tenant, area.id, area.label, area.art]
    );
  }
}
