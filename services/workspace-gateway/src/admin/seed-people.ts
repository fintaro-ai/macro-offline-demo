/**
 * Admin seeding of the person directory until SyncLogin is connected:
 * `bun run seed-people <file.json>` with
 * `{ "people": DirectoryEntry[], "dataAreas"?: { "<tenant>": DataArea[] } }`.
 * Inserts or replaces by Macro user id; never deletes.
 */
import { z } from 'zod';
import {
  DATA_AREA,
  DIRECTORY_ENTRY,
  SqlitePersonDirectory,
} from '../identity/directory';
import { openDatabase } from '../store/database';

const SEED_FILE = z.object({
  people: z.array(DIRECTORY_ENTRY),
  dataAreas: z.record(z.string(), z.array(DATA_AREA)).default({}),
});

const path = process.argv[2];
if (!path) {
  console.error('Usage: bun run seed-people <file.json>');
  process.exit(1);
}

const seed = SEED_FILE.parse(await Bun.file(path).json());
const { DATABASE_PATH } = z
  .object({ DATABASE_PATH: z.string().min(1) })
  .parse(process.env);
const db = openDatabase(DATABASE_PATH);
const directory = new SqlitePersonDirectory(db);

db.transaction(() => {
  for (const person of seed.people) directory.upsertPerson(person);
  for (const [tenant, areas] of Object.entries(seed.dataAreas)) {
    for (const area of areas) directory.upsertDataArea(tenant, area);
  }
})();

console.log(
  `Seeded ${seed.people.length} people and ${Object.values(seed.dataAreas).flat().length} data areas.`
);
db.close();
