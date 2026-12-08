/**
 * The screens of the workplace (level 1). Who sees which screen is decided
 * by rights groups (right `screen:<id>`), not by the role. `seite` is the
 * shell's page id (`#/workspace/<seite>`).
 */
export type ScreenId =
  | 'chat'
  | 'dashboard'
  | 'wissen'
  | 'sandbox'
  | 'lage'
  | 'manufaktur';

/** The shell's page ids (`features/workspace-shell/core/pages.ts`). */
export type SeitenId =
  | 'dashboard'
  | 'welcome'
  | 'communication'
  | 'brain'
  | 'brain-approvals'
  | 'sandbox'
  | 'cockpit'
  | 'workshop'
  | 'delivery-notes'
  | 'overview'
  | 'ceo'
  | 'team'
  | 'approvals'
  | 'rights'
  | 'order'
  | 'setup';

export interface Screen {
  id: ScreenId;
  label: string;
  kurz: string;
  seite: SeitenId;
  icon: 'message' | 'layout' | 'brain' | 'monitor' | 'radar' | 'hammer';
  beschreibung: string;
}

export const SCREENS: Screen[] = [
  {
    id: 'chat',
    label: 'Kommunikation',
    kurz: 'Kommunikation',
    seite: 'communication',
    icon: 'message',
    beschreibung:
      'Mit dem Assistenten, dem Team und den Agenten schreiben – wie in Slack, auch WhatsApp, Signal und Teams.',
  },
  {
    id: 'dashboard',
    label: 'Mein Dashboard',
    kurz: 'Dashboard',
    seite: 'dashboard',
    icon: 'layout',
    beschreibung:
      'Das selbst gebaute Dashboard mit den eigenen Zahlen, Terminen und Aufgaben.',
  },
  {
    id: 'wissen',
    label: '2nd Brain',
    kurz: '2nd Brain',
    seite: 'brain',
    icon: 'brain',
    beschreibung: 'Das Second Brain: suchen, Neues sehen, Wissen freigeben.',
  },
  {
    id: 'sandbox',
    label: 'Sandbox',
    kurz: 'Sandbox',
    seite: 'sandbox',
    icon: 'monitor',
    beschreibung:
      'Den Agenten bei der Arbeit zuschauen – live im Browser oder am Windows-Rechner, auf bis zu sieben Bildschirmen.',
  },
  {
    id: 'lage',
    label: 'Admin-Cockpit',
    kurz: 'Cockpit',
    seite: 'cockpit',
    icon: 'radar',
    beschreibung:
      'Was gerade passiert und was auf eine Freigabe wartet: Agenten, Aufgaben, Wissen, Abnahmen.',
  },
  {
    id: 'manufaktur',
    label: 'Manufaktur',
    kurz: 'Manufaktur',
    seite: 'workshop',
    icon: 'hammer',
    beschreibung:
      'Eigene Agenten und Skills bauen, testen und zur Abnahme geben.',
  },
];

export function screenById(id: string | null | undefined): Screen | undefined {
  return SCREENS.find((s) => s.id === id);
}

/** The screen a page belongs to (the welcome page is the dashboard's). */
export function screenFuerSeite(seite: string): Screen | undefined {
  if (seite === 'welcome') return screenById('dashboard');
  if (seite === 'brain-approvals') return screenById('wissen');
  return SCREENS.find((s) => s.seite === seite);
}
