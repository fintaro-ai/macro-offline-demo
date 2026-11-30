import type { DemoStore } from '../../../store/store';
import type { DocInfo } from '../model';
import type { RoomSeed } from '../sync/rooms';

type KindSeeder = (store: DemoStore, id: string, doc: DocInfo) => Promise<RoomSeed>;

const SEEDERS = new Map<string, KindSeeder>();

/** Canvas and spreadsheet modules register how their rooms start. */
export function registerKindSeeder(fileType: string, seed: KindSeeder): void {
  SEEDERS.set(fileType, seed);
}

export function kindSeeder(fileType: string | null): KindSeeder | undefined {
  return fileType ? SEEDERS.get(fileType) : undefined;
}
