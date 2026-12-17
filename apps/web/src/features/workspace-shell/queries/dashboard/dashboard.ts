/**
 * The dashboard's backend (`/workspace/dashboard…`, `/workspace/werkzeuge`):
 * the page data, saving versions, undo, building by rules, and the data
 * tools a program's `Query(...)` calls.
 */
import { throwOnErr } from '@core/util/result';
import { queryClient } from '@queries/client';
import { workspaceClient } from '@service-storage/workspace';
import { queryOptions } from '@tanstack/solid-query';
import { callId, type ToolCall } from '../../core/dashboard/program';
import { shellKeys } from '../shell/keys';
import { dashboardKeys } from './keys';

export type DashboardPage = {
  /** Null when the person has no dashboard yet (the welcome page comes first). */
  programm: string | null;
  versionen: number;
  werkzeuge: string[];
  ki: boolean;
  /** Block id → its label, for the arrange list. */
  labels: Record<string, string>;
  /** Up to four blocks not on the dashboard yet. */
  vorschlaege: string[];
};

export type WunschChip = { id: string; label: string; vorgeschlagen: boolean };

export type AbteilungsVorlage = {
  id: string;
  label: string;
  beschreibung: string;
  bloecke: string[];
};

export type Arbeitsweise = 'chat' | 'dashboard' | 'beides';

export type WelcomePage = {
  vorname: string;
  titel: string;
  chips: WunschChip[];
  werkzeuge: string[];
  ki: boolean;
  abteilungStart: string;
  weiseStart: Arbeitsweise | null;
  chat: boolean;
  abteilungen: AbteilungsVorlage[];
};

export type DashboardStand = {
  programm: string | null;
  versionen: { programm: string; zeit: string; anlass: string }[];
};

export type BauErgebnis = {
  programm: string;
  /** `voll`: the whole new program; `patch`: changed statements to merge. */
  art: 'voll' | 'patch';
  antwort: string | null;
  quelle: string;
};

export function dashboardPageOptions() {
  return queryOptions({
    ...dashboardKeys.page,
    queryFn: () =>
      throwOnErr(() => workspaceClient.get<DashboardPage>('/dashboard/page')),
  });
}

export function welcomePageOptions() {
  return queryOptions({
    ...dashboardKeys.welcome,
    queryFn: () =>
      throwOnErr(() => workspaceClient.get<WelcomePage>('/dashboard/welcome')),
  });
}

/** The data of one `Query(tool, args)`; rights are checked by the backend. */
export function dashboardToolOptions(call: ToolCall) {
  return queryOptions({
    ...dashboardKeys.tool(call.tool, callId(call)),
    queryFn: () =>
      throwOnErr(() =>
        workspaceClient.post<Record<string, unknown>>(
          `/werkzeuge/${encodeURIComponent(call.tool)}`,
          call.args
        )
      ),
    staleTime: 30_000,
    retry: false,
  });
}

/** The page's data and the frame's start page follow the saved dashboard. */
function refreshPage() {
  queryClient.invalidateQueries({ queryKey: dashboardKeys.page.queryKey });
  queryClient.invalidateQueries({ queryKey: shellKeys.me.queryKey });
}

/** Saves a new version; fails when the program would break the dashboard. */
export async function saveDashboard(programm: string, anlass: string) {
  const stand = await throwOnErr(() =>
    workspaceClient.put<DashboardStand>('/dashboard', { programm, anlass })
  );
  refreshPage();
  return stand;
}

/** Restores the previous version. */
export async function undoDashboard() {
  const stand = await throwOnErr(() =>
    workspaceClient.delete<DashboardStand>('/dashboard')
  );
  refreshPage();
  return stand;
}

/** Clears the dashboard, keeping its versions, so the welcome page comes first. */
export async function clearDashboard() {
  const stand = await throwOnErr(() =>
    workspaceClient.delete<DashboardStand>('/dashboard?alles=1')
  );
  refreshPage();
  return stand;
}

/** A change from one sentence. */
export async function changeDashboard(programm: string, wunsch: string) {
  return throwOnErr(() =>
    workspaceClient.post<BauErgebnis>('/dashboard/bauen', {
      modus: 'aendern',
      programm,
      wunsch,
    })
  );
}

/** A new dashboard from chosen blocks and free text. */
export async function buildDashboard(wuensche: string[], freitext: string) {
  return throwOnErr(() =>
    workspaceClient.post<BauErgebnis>('/dashboard/bauen', {
      modus: 'neu',
      wuensche,
      freitext,
    })
  );
}

/** Saves the department and way of working chosen on the welcome page. */
export async function saveWorkplace(body: {
  abteilung: string;
  arbeitsweise: Arbeitsweise;
}) {
  const reply = await throwOnErr(() =>
    workspaceClient.put<{ ok: boolean }>('/arbeitsplatz', body)
  );
  queryClient.invalidateQueries({ queryKey: shellKeys._def });
  queryClient.invalidateQueries({ queryKey: dashboardKeys.welcome.queryKey });
  return reply;
}
