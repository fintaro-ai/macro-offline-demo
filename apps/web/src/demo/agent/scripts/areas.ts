/**
 * The app areas the agent can open, and how it opens one the way a visitor
 * would: the rail on desktop, the dock or its More sheet on a phone.
 */
import { SIDEBAR_NEXT_NAV_ITEMS } from '@components/app/sidebar-next/nav-items';
import type { Choice } from '../core/catalogue';
import {
  type AgentStep,
  type CallContext,
  call,
  click,
  navigate,
  press,
  type ScriptContext,
  waitFor,
} from '../core/script';
import { byData, byRole, type Target } from '../core/target';

/** What people call each area, in German and English (see `Choice.names`). */
const AREA_NAMES: Record<string, readonly string[]> = {
  home: ['start', 'startseite', 'home', 'uebersicht', 'overview'],
  mail: ['e mail*', 'email*', 'mail*', 'posteingang', 'inbox'],
  calendar: ['kalender', 'calendar', 'termine'],
  tasks: ['aufgaben', 'aufgabenliste', 'tasks', 'task list', 'todos', 'to dos'],
  documents: ['drive', 'dokumente', 'documents', 'dateien', 'files'],
  channels: [
    'chat*',
    'kanal',
    'kanaele*',
    'channels',
    'nachrichten',
    'messages',
  ],
  agents: ['agenten', 'agents', 'ki assistent*', 'ai assistant*'],
  companies: [
    'kunden',
    'customers',
    'crm',
    'vertriebspipeline',
    'sales pipeline',
    'pipeline',
    'unternehmen',
    'companies',
  ],
  'branding-studio': [
    'branding studio',
    'branding',
    'brand studio',
    'markenstudio',
  ],
  notifications: ['benachrichtigungen', 'notifications'],
};

export type AgentArea = {
  id: string;
  label: string;
  /** Where the area's rail entry leads, e.g. `/tasks`. */
  href: string;
  /** The first path segment, which every route of the area starts with. */
  route: string;
};

export function agentAreas(): AgentArea[] {
  return SIDEBAR_NEXT_NAV_ITEMS.flatMap((item) => {
    if (!AREA_NAMES[item.id] || !item.href) return [];
    const [path = ''] = item.href.split('?');
    const [, first = ''] = path.split('/');
    return [{ id: item.id, label: item.label, href: path, route: `/${first}` }];
  });
}

export function areaChoices(): Choice[] {
  return agentAreas().map((area) => ({
    id: area.id,
    label: area.label,
    names: [...(AREA_NAMES[area.id] ?? []), area.label],
  }));
}

const STUDIO_AREA = 'branding-studio';
const APPEAR_MS = 1500;

/** Whether the target shows within a moment, e.g. in a menu that just opened. */
async function appears(screen: CallContext, target: Target): Promise<boolean> {
  try {
    await screen.perform(waitFor({ target, timeoutMs: APPEAR_MS }));
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens an area through the navigation on screen. Which control that is
 * depends on the layout and on what the visitor pinned, so the step looks
 * first: the rail entry, a dock button, the More menu, and only then the
 * address bar.
 */
export function openArea(context: ScriptContext, areaId: string): AgentStep[] {
  const area = agentAreas().find((entry) => entry.id === areaId);
  if (!area) return [];

  const railEntry = byData('sidebar-next-item', area.id);
  const namedButton = byRole('button', area.label);
  const more = context.touch
    ? byRole('button', context.t('mobile.moreViews'))
    : byData('sidebar-next-item', 'more');
  const moreEntry = context.touch
    ? namedButton
    : byRole('menuitem', area.label, { contains: true });

  // On a phone the Branding Studio is opened from the demo controls.
  const demoControls = byRole('button', context.t('demo.shellMenuItem'));
  const openStudio = byRole('button', context.t('demo.panelOpenStudio'));

  return [
    call(
      async (screen) => {
        const route = screen.route();
        if (route === area.route || route.startsWith(`${area.route}/`)) return;
        // A document left open beside the next area (`/drive/md/<id>/~/mail`)
        // keeps the rail entry from replacing it: start from the area alone.
        if (route.includes('/~/')) return screen.perform(navigate(area.href));
        if (screen.find(railEntry)) return screen.perform(click(railEntry));
        if (screen.find(namedButton)) return screen.perform(click(namedButton));

        if (screen.find(more)) {
          await screen.perform(click(more));
          if (await appears(screen, moreEntry)) {
            return screen.perform(click(moreEntry));
          }
          if (
            area.id === STUDIO_AREA &&
            (await appears(screen, demoControls))
          ) {
            await screen.perform(click(demoControls));
            return screen.perform(click(openStudio));
          }
          await screen.perform(press('Escape'));
        }
        await screen.perform(navigate(area.href));
      },
      { label: `open ${area.id}` }
    ),
    waitFor({ route: area.route, idle: true, label: `${area.id} is open` }),
  ];
}
