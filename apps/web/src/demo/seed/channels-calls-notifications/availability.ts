/**
 * Availability: what the colleagues have said about being interrupted.
 *
 * The cast is set so the three rules of
 * `features/availability/core/status.ts` are all visible at once in a seeded
 * world: a status that has already run out, a status with a note and an end,
 * and someone under "do not disturb" who is sitting in the open room, where
 * the room beats the status.
 */
import {
  type AvailabilityRow,
  COMMS_TABLES,
} from '../../handlers/channels-calls-notifications/model';
import type { DemoWorld } from '../../store/types';
import type { DemoSeedContext } from '../registry';

type SeedStatus = {
  person: string;
  kind: AvailabilityRow['kind'];
  /** Minutes from now; a past value is a status that has run out. */
  endsInMinutes: number | null;
  note?: { de: string; en: string };
  setMinutesAgo: number;
};

const SEED_STATUSES: readonly SeedStatus[] = [
  {
    person: 'miriam',
    kind: 'focus',
    endsInMinutes: 70,
    note: { de: 'Release-Branch', en: 'Release branch' },
    setMinutesAgo: 20,
  },
  {
    person: 'sophie',
    kind: 'focus',
    endsInMinutes: 25,
    setMinutesAgo: 65,
  },
  {
    person: 'anna',
    kind: 'break',
    endsInMinutes: 35,
    note: { de: 'Mittagspause', en: 'Lunch' },
    setMinutesAgo: 25,
  },
  {
    person: 'jonas',
    kind: 'dnd',
    endsInMinutes: 45,
    note: { de: 'Kundentermin', en: 'With a customer' },
    setMinutesAgo: 15,
  },
  // Sitting in the open room, so the server leaves them out of the list and
  // the room answers for them instead; the status comes back when they leave.
  {
    person: 'tobias',
    kind: 'dnd',
    endsInMinutes: 120,
    setMinutesAgo: 90,
  },
  // Ran out an hour ago: it must read as free again without anyone clearing it.
  {
    person: 'lukas',
    kind: 'break',
    endsInMinutes: -60,
    note: { de: 'Kurz weg', en: 'Back soon' },
    setMinutesAgo: 150,
  },
];

export function seedAvailability(world: DemoWorld, ctx: DemoSeedContext): void {
  world.tables[COMMS_TABLES.availability] ??= {};
  const rows = world.tables[COMMS_TABLES.availability];
  for (const seed of SEED_STATUSES) {
    const userId = ctx.person(seed.person)?.userId;
    if (!userId) continue;
    rows[userId] = {
      id: userId,
      kind: seed.kind,
      until:
        seed.endsInMinutes === null
          ? null
          : ctx.at({ minutes: seed.endsInMinutes }),
      note: seed.note ? ctx.text(seed.note) : null,
      setAt: ctx.at({ minutes: -seed.setMinutesAgo }),
    } satisfies AvailabilityRow;
  }
}
