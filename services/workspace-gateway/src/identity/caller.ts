/**
 * The caller of a `/workspace` route: the Macro user from the forwarded
 * session, mapped to a workspace person through the directory, with
 * effective rights from the tenant's rights state. Every route resolves it
 * first; the access helpers below answer 403 like the demo's
 * `apiMitScreen` / `apiMitRolle`.
 */
import type { Persona } from '../../../../apps/web/src/features/workspace-shell/core/shell-types';
import { forbidden } from '../errors';
import type { ForwardedAuth, MacroPort } from '../macro/client';
import type { JsonStore, TenantStore } from '../store/json-store';
import type { PersonDirectory } from './directory';
import {
  anwenden,
  darf,
  RECHTE_KEY,
  type Recht,
  type RechteStand,
  type ScreenId,
  standardRechte,
} from './rights';

export interface Caller {
  persona: Persona;
  tenant: string;
  /** The tenant's own store. */
  store: TenantStore;
  /** The caller's session, forwarded on every Macro call. */
  auth: ForwardedAuth;
  /** Data areas of the caller that are projects (project tools). */
  projekte: string[];
}

export interface CallerSources {
  macro: MacroPort;
  directory: PersonDirectory;
  store: JsonStore;
}

export type CallerResult =
  | { kind: 'caller'; caller: Caller }
  | { kind: 'signed-out' }
  | { kind: 'no-profile' };

/**
 * The caller from the session: signed out without a valid human session,
 * no profile when the directory does not know the Macro user.
 */
export async function resolveCaller(
  sources: CallerSources,
  auth: ForwardedAuth
): Promise<CallerResult> {
  if (!auth.cookie && !auth.authorization) return { kind: 'signed-out' };

  const user = await sources.macro.whoAmI(auth);
  if (!user) return { kind: 'signed-out' };

  const entry = sources.directory.byMacroUser(user.userId);
  if (!entry) return { kind: 'no-profile' };
  const store = sources.store.forTenant(entry.tenant);
  const name = user.name ?? entry.name ?? 'Mitarbeiter:in';

  const persona: Persona = {
    id: entry.personId,
    userId: user.userId,
    name,
    vorname: entry.vorname ?? name.split(/\s+/)[0] ?? name,
    titel: entry.titel,
    abteilung: entry.abteilung,
    rolle: entry.rolle,
    gruppen: entry.gruppen,
    farbe: entry.farbe,
  };
  const stand = store.read<RechteStand>(RECHTE_KEY, standardRechte());
  const mitRechten = anwenden(
    persona,
    { rechtegruppen: entry.rechtegruppen, bereiche: entry.gruppen },
    stand
  );

  const projektIds = new Set(
    sources.directory
      .dataAreas(entry.tenant)
      .filter((area) => area.art === 'projekt')
      .map((area) => area.id)
  );

  const caller: Caller = {
    persona: mitRechten,
    tenant: entry.tenant,
    store,
    auth,
    projekte: (mitRechten.gruppen ?? []).filter((g) => projektIds.has(g)),
  };
  return { kind: 'caller', caller };
}

/** Signed in and one of the screens granted, or one of `auchRollen`. */
export function requireScreens(
  caller: Caller,
  screens: readonly ScreenId[],
  auchRollen: readonly Persona['rolle'][] = []
): void {
  const p = caller.persona;
  const allowed =
    screens.some((s) => darf(p, `screen:${s}`)) || auchRollen.includes(p.rolle);
  if (!allowed) throw forbidden();
}

/** The IT level: role `it-admin`. */
export function requireIt(caller: Caller): void {
  if (caller.persona.rolle !== 'it-admin') throw forbidden();
}

/** May approve or reject a waiting sandbox step: IT, or the cockpit right. */
export function darfSandboxFreigeben(caller: Caller): boolean {
  const p = caller.persona;
  return p.rolle === 'it-admin' || darf(p, 'screen:lage');
}

export function requireRight(caller: Caller, recht: Recht, error: string) {
  if (!darf(caller.persona, recht)) throw forbidden(error);
}
