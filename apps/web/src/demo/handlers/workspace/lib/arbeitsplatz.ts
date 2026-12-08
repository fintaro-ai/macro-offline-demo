/**
 * The person's workplace settings (department template and way of working
 * from onboarding 2) and where they start.
 */
import { type Persona, startseite } from './personas';
import { darf, screensVon } from './rechte';
import { SCREENS, type ScreenId, type SeitenId, screenById } from './screens';
import { readJson } from './store';

export type Arbeitsweise = 'chat' | 'dashboard' | 'beides';

export interface Einstellungen {
  abteilung?: string;
  arbeitsweise?: Arbeitsweise;
}

/** Department templates of onboarding 2 (ids of the dashboard's templates). */
export const ABTEILUNGS_VORLAGEN = [
  'vertrieb',
  'marketing',
  'office',
  'projekte',
  'technik',
  'gf',
] as const;

export function einstellungen(pid: string): Einstellungen {
  return readJson<Einstellungen>(`arbeitsplatz-${pid}`, {});
}

/** Preselection from the person's department (a template id). */
export function abteilungFuer(abteilung: string): string {
  return (
    (
      {
        Geschäftsführung: 'gf',
        Vertrieb: 'vertrieb',
        Projekte: 'projekte',
        Technik: 'technik',
        Marketing: 'marketing',
        'Office / Verwaltung': 'office',
        IT: 'office',
      } as Record<string, string>
    )[abteilung] ?? 'office'
  );
}

/** Whether the person has built a dashboard (otherwise the welcome page comes first). */
export function hatDashboard(pid: string): boolean {
  return Boolean(
    readJson<{ programm: string | null }>(`dashboard-${pid}`, {
      programm: null,
    }).programm
  );
}

/** The level-1 pages the person may open, in screen order, plus granted modules. */
export function seitenVon(p: Persona): SeitenId[] {
  const seiten: SeitenId[] = SCREENS.filter((s) =>
    darf(p, `screen:${s.id}`)
  ).map((s) => s.seite);
  if (darf(p, 'modul:lieferscheine')) seiten.push('delivery-notes');
  return seiten;
}

function screenSeite(id: ScreenId, pid: string): SeitenId {
  if (id === 'dashboard' && !hatDashboard(pid)) return 'welcome';
  return screenById(id)?.seite ?? 'dashboard';
}

/** The first page after signing in: by role, rights and chosen way of working. */
export function startseiteFuer(p: Persona): SeitenId {
  if (p.rolle !== 'mitarbeiter') return startseite(p);
  const screens = screensVon(p);
  const [erster] = screens;
  if (!erster) return 'dashboard';
  const e = einstellungen(p.id);
  if (e.arbeitsweise === 'chat' && screens.includes('chat'))
    return 'communication';
  if (screens.includes('dashboard')) return screenSeite('dashboard', p.id);
  return screenSeite(erster, p.id);
}
