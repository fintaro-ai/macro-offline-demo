/**
 * The person's workplace settings (department template and way of working
 * from the welcome page) and where they start. Ported from the demo's
 * `lib/arbeitsplatz.ts`.
 */
import type {
  Einstellungen,
  Persona,
} from '../../../../apps/web/src/features/workspace-shell/core/shell-types';
import {
  darf,
  SCREENS,
  type SeitenId,
  screenSeite,
  screensVon,
} from '../identity/rights';
import type { TenantStore } from '../store/json-store';
import { hatDashboard } from './dashboard/state';

/** Department templates of the welcome page (dashboard template ids). */
export const ABTEILUNGS_VORLAGEN = [
  'vertrieb',
  'marketing',
  'office',
  'projekte',
  'technik',
  'gf',
] as const;

export const ARBEITSWEISEN = ['chat', 'dashboard', 'beides'] as const;

export const einstellungenKey = (personId: string) =>
  `arbeitsplatz-${personId}`;

export function einstellungen(store: TenantStore, personId: string) {
  return store.read<Einstellungen>(einstellungenKey(personId), {});
}

const VORLAGE_FUER_ABTEILUNG: Record<string, string> = {
  Geschäftsführung: 'gf',
  Vertrieb: 'vertrieb',
  Projekte: 'projekte',
  Technik: 'technik',
  Marketing: 'marketing',
  'Office / Verwaltung': 'office',
  IT: 'office',
};

/** The template preselected for a department name. */
export function abteilungFuer(abteilung: string): string {
  return VORLAGE_FUER_ABTEILUNG[abteilung] ?? 'office';
}

/** The pages of the granted screens in screen order, plus granted modules. */
export function seitenVon(p: Persona): SeitenId[] {
  const seiten = SCREENS.filter((s) => darf(p, `screen:${s.id}`)).map(
    (s) => s.seite
  );
  if (darf(p, 'modul:lieferscheine')) seiten.push('delivery-notes');
  return seiten;
}

/**
 * The first page after signing in: `it-admin` → overview; other roles that
 * are not `mitarbeiter` → dashboard; employees by way of working and screens
 * (the welcome page while no dashboard is saved).
 */
export function startseiteFuer(store: TenantStore, p: Persona): SeitenId {
  if (p.rolle === 'it-admin') return 'overview';
  if (p.rolle !== 'mitarbeiter') return 'dashboard';

  const screens = screensVon(p);
  const [erster] = screens;
  if (!erster) return 'dashboard';

  const e = einstellungen(store, p.id);
  if (e.arbeitsweise === 'chat' && screens.includes('chat')) {
    return 'communication';
  }

  const ziel = screens.includes('dashboard') ? 'dashboard' : erster;
  if (ziel === 'dashboard' && !hatDashboard(store, p.id)) return 'welcome';
  return screenSeite(ziel);
}
