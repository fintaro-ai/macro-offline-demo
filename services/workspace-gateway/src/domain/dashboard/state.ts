/**
 * The saved dashboard of a person: the program and up to 20 earlier
 * versions. A person who never had one gets their role's default on the
 * first read; after "clear all" the empty state is stored and the welcome
 * page shows.
 */
import type { Persona } from '../../../../../apps/web/src/features/workspace-shell/core/shell-types';
import type { TenantStore } from '../../store/json-store';
import { standardDashboard } from './generator';

export type DashboardVersion = {
  programm: string;
  zeit: string;
  anlass: string;
};
export type DashboardStand = {
  programm: string | null;
  versionen: DashboardVersion[];
};

export const MAX_VERSIONEN = 20;
export const MAX_LAENGE = 50_000;
export const LEER: DashboardStand = { programm: null, versionen: [] };

export const dashboardKey = (personId: string) => `dashboard-${personId}`;

export function hatDashboard(store: TenantStore, personId: string): boolean {
  return Boolean(
    store.read<DashboardStand>(dashboardKey(personId), LEER).programm
  );
}

/** The saved state; stores the default dashboard on a person's first read. */
export function stand(
  store: TenantStore,
  p: Persona,
  werkzeuge: readonly string[],
  now: Date
): DashboardStand {
  const gespeichert = store.read<DashboardStand | null>(
    dashboardKey(p.id),
    null
  );
  if (gespeichert) return gespeichert;

  const neu: DashboardStand = {
    programm: standardDashboard(p, werkzeuge, now),
    versionen: [],
  };
  store.write(dashboardKey(p.id), neu);
  return neu;
}
