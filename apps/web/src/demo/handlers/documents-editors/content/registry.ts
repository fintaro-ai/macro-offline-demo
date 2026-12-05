import type { DemoStore } from '../../../store/store';
import type { DocInfo } from '../model';
import type { RoomSeed } from '../sync/rooms';

type KindSeeder = (
  store: DemoStore,
  id: string,
  doc: DocInfo
) => Promise<RoomSeed>;

const SEEDERS = new Map<string, KindSeeder>();

/** Canvas and spreadsheet modules register how their rooms start. */
export function registerKindSeeder(fileType: string, seed: KindSeeder): void {
  SEEDERS.set(fileType, seed);
}

export function kindSeeder(fileType: string | null): KindSeeder | undefined {
  return fileType ? SEEDERS.get(fileType) : undefined;
}

type SurfaceSeeder = (
  store: DemoStore,
  id: string
) => Promise<RoomSeed | undefined>;

const SURFACE_SEEDERS: SurfaceSeeder[] = [];

/**
 * A surface another domain owns (a form's layout) registers how its room
 * starts; it answers `undefined` for ids that are not its own.
 */
export function registerSurfaceSeeder(seed: SurfaceSeeder): void {
  SURFACE_SEEDERS.push(seed);
}

export async function surfaceSeed(
  store: DemoStore,
  id: string
): Promise<RoomSeed | undefined> {
  for (const seed of SURFACE_SEEDERS) {
    const answer = await seed(store, id);
    if (answer) return answer;
  }
  return undefined;
}
