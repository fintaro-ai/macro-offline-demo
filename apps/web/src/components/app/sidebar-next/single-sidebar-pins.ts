import { financeEnabled } from '@app/demo/finance/enabled';
import { DEMO_MODE } from '@app/demo/mode';
import { DEMO_NAV_ORDER } from '@app/demo/nav-order';
import { BRANDING_STUDIO_VIEW_ID } from '@app/demo/studio/ui/route-path';
import { DEMO_TOOLS } from '@app/demo/tools';
import { makePersistedState } from '@app/lib/persistence';
import {
  demoAllProductsNav,
  isFeatureEnabled,
} from '@core/constant/featureFlags';
import { useUserId } from '@core/context/user';
import { createUserScopedStorage } from '@core/util/userScopedStorage';
import { createMemo, createSignal } from 'solid-js';
import { z } from 'zod';
import { SIDEBAR_NEXT_NAV_ITEMS } from './nav-items';

/**
 * Pinned until someone changes them: Email, Calendar, Tasks, Drive. With
 * `demoAllProductsNav` (on in every offline demo, `src/demo/flags.ts`) every
 * product is pinned in the demo's grouped order (`DEMO_NAV_ORDER`), Home
 * first; only the Branding Studio pin (src/demo/studio) right after Home
 * needs `?demo-tools`.
 */
export function defaultSingleSidebarPins(build: {
  allProducts: boolean;
  demoTools: boolean;
  finance?: boolean;
}): string[] {
  const tools = build.demoTools
    ? ['home', ...(build.finance ? ['finance'] : []), BRANDING_STUDIO_VIEW_ID]
    : [];
  if (!build.allProducts) {
    return [...tools, 'mail', 'calendar', 'tasks', 'documents'];
  }
  return [...new Set([...tools, ...DEMO_NAV_ORDER])];
}

export const DEFAULT_SINGLE_SIDEBAR_PINS: readonly string[] =
  defaultSingleSidebarPins({
    allProducts: DEMO_MODE && isFeatureEnabled(demoAllProductsNav),
    demoTools: DEMO_MODE && DEMO_TOOLS,
    finance: financeEnabled,
  });

const pinsSchema = z.array(z.string());
const storage = createUserScopedStorage('macro:single-sidebar:pins');
const KNOWN_IDS = new Set<string>(
  SIDEBAR_NEXT_NAV_ITEMS.map((item) => item.id)
);

/** Saved pins without ids the catalog no longer has, each once, in order. */
export function normalizePins(saved: readonly string[]): string[] {
  return [...new Set(saved.filter((id) => KNOWN_IDS.has(id)))];
}

/**
 * The single sidebar's pinned destinations, in order, saved per user. A
 * destination the account can't see stays saved and is skipped on display.
 */
export function useSingleSidebarPins() {
  const userId = useUserId();
  const pinsFor = createMemo(() => {
    const id = userId();
    const [pins, setPins] = makePersistedState(
      createSignal<string[]>([...DEFAULT_SINGLE_SIDEBAR_PINS]),
      {
        storages: {
          restore: () => {
            if (!id) return;
            const raw = storage.read(id);
            if (!raw) return;
            const parsed = pinsSchema.safeParse(JSON.parse(raw));
            if (parsed.success) return normalizePins(parsed.data);
          },
          write: (value) => {
            if (id) storage.write(id, JSON.stringify(value));
          },
        },
      }
    );
    return { pins, setPins };
  });

  const pins = () => pinsFor().pins();
  const isPinned = (id: string) => pins().includes(id);
  const setPinned = (id: string, pinned: boolean) =>
    pinsFor().setPins((current) =>
      pinned
        ? normalizePins([...current, id])
        : current.filter((pin) => pin !== id)
    );

  return { pins, isPinned, setPinned };
}
