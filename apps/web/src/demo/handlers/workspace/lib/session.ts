/**
 * The signed-in person: the demo session's Macro user as a persona with
 * effective rights. Route handlers use `apiPersona` / `apiMitScreen` /
 * `apiMitRolle`, which answer a JSON 401 or 403 like the original routes.
 */
import { status } from '../../../runtime/reply';
import { getDemoStore } from '../../../store/current';
import { currentUser, users } from '../../auth/model';
import { demoSicherstellen } from './demo-start';
import { type Persona, personaById, personaFuerNutzer } from './personas';
import { darf, mitRechten } from './rechte';
import type { ScreenId } from './screens';

/** The signed-in person with effective rights, or null when signed out. */
export function getPersona(): Persona | null {
  const user = currentUser({ store: getDemoStore() });
  if (!user || user.isAgent) return null;
  // Every workspace route reads the person first: the demo fills itself here once.
  demoSicherstellen();
  return mitRechten(personaFuerNutzer(user));
}

/** For API routes: 401 without a session. */
export function apiPersona(): Persona | Response {
  const p = getPersona();
  if (!p) return status(401, { error: 'Nicht angemeldet' });
  return p;
}

/**
 * For data behind a screen: signed in AND at least one of the screens
 * granted (or one of the additionally allowed roles). When the IT takes a
 * screen away, its data closes too.
 */
export function apiMitScreen(
  screens: ScreenId[],
  auchRollen: Persona['rolle'][] = []
): Persona | Response {
  const p = apiPersona();
  if (p instanceof Response) return p;
  if (
    screens.some((s) => darf(p, `screen:${s}`)) ||
    auchRollen.includes(p.rolle)
  )
    return p;
  return status(403, { error: 'Das ist für dich nicht freigeschaltet.' });
}

/** For routes bound to a role (IT level): 403 for anyone else. */
export function apiMitRolle(...rollen: Persona['rolle'][]): Persona | Response {
  const p = apiPersona();
  if (p instanceof Response) return p;
  if (rollen.includes(p.rolle)) return p;
  return status(403, { error: 'Das ist für dich nicht freigeschaltet.' });
}

/**
 * Signs in another demo person (a Macro user id or a persona id). Returns
 * false for an unknown user or an agent.
 */
export function setSession(userOrPersonaId: string): boolean {
  const store = getDemoStore();
  const userId = personaById(userOrPersonaId)?.userId ?? userOrPersonaId;
  const user = users(store).get(userId);
  if (!user || user.isAgent) return false;
  store.setSession({ signedIn: true, userId: user.id });
  return true;
}
