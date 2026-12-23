/**
 * Which cast the world of this boot is made of (`seed/world/`). The brand
 * decides: the Kira kits open the Kira brand's team, everything else the
 * default Alpenblick cast. The installer calls `applyBootWorldPack` once,
 * after the brand is known and before the store loads, because seeds and
 * handlers read the cast through live bindings.
 *
 * Each pack has its own saved world (`worldKey`), so switching brands keeps
 * each world's changes. What a switch cannot keep is the page itself: the
 * session names a person of the other pack, and the app's caches are keyed by
 * user, so the first boot on another pack remaps the session and clears the
 * caches (not the worlds).
 */
import { bootKitId } from '../agent/persona/current';
import { applyPendingWipe } from '../lifecycle';
import { isStudioOnboardingPreview } from '../mode';
import {
  activateWorldPack,
  DEFAULT_WORLD_PACK_ID,
  DEMO_PACK,
  DEMO_WORLD_PACKS,
} from '../seed/world';
import { createRewriter, setRuntimeWorldRewriter } from '../seed/world/rewrite';
import type { DemoWorldPack } from '../seed/world/types';
import { setDemoWorldOmissions } from '../settings/access';
import { readDemoMeta, writeDemoMeta } from './meta';
import type { DemoSession } from './types';

/** The id of the pack the world loads for. Read after `applyBootWorldPack`. */
export function activeWorldPackId(): string {
  return DEMO_PACK.id;
}

function packById(id: string | undefined): DemoWorldPack | undefined {
  return DEMO_WORLD_PACKS.find((pack) => pack.id === id);
}

/** The same person in another pack, by seed key; the signed-in user when there is none. */
export function remapUserId(
  userId: string,
  from: DemoWorldPack,
  to: DemoWorldPack
): string {
  const fromPerson = [...from.people, from.newHire].find(
    (person) => person.userId === userId
  );
  if (!fromPerson) return to.people[0]!.userId;
  const key = to.aliases[fromPerson.key] ?? fromPerson.key;
  const toPerson = [...to.people, to.newHire].find(
    (person) => person.key === key
  );
  return (toPerson ?? to.people[0]!).userId;
}

/** A session that names a person of another pack, moved onto the same seat in this one. */
export function remapSession(
  session: DemoSession | undefined,
  from: DemoWorldPack,
  to: DemoWorldPack
): DemoSession | undefined {
  if (!session?.userId) return session;
  return { ...session, userId: remapUserId(session.userId, from, to) };
}

/**
 * Activates the pack of this boot's brand and handles a change since the
 * last boot. A page inside a Branding Studio onboarding preview shares the
 * parent's storage: it follows the parent's pack and writes nothing.
 */
export function applyBootWorldPack(): DemoWorldPack {
  const pack = activateWorldPack(bootKitId());
  setDemoWorldOmissions(pack.omits);
  const meta = readDemoMeta();
  setRuntimeWorldRewriter(createRewriter(pack, meta.locale));
  if (isStudioOnboardingPreview()) return pack;

  const before = packById(meta.worldPack) ?? packById(DEFAULT_WORLD_PACK_ID)!;
  if (before.id === pack.id) return pack;

  writeDemoMeta({
    ...meta,
    worldPack: pack.id,
    session: remapSession(meta.session, before, pack),
    pendingWipe: {
      scope: 'caches',
      databases: meta.knownDatabases ?? [],
      keepWorlds: true,
    },
  });
  applyPendingWipe();
  return pack;
}
