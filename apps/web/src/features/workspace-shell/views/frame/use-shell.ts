import { queryReadyGate } from '@queries/gate';
import { useQuery } from '@tanstack/solid-query';
import {
  navFor,
  type ScreenId,
  screenForPage,
  screensOf,
  usesStage,
} from '../../core/nav';
import { LEVEL_1_PAGES } from '../../core/pages';
import {
  useCurrentWorkspacePage,
  useOpenWorkspacePage,
} from '../../primitives/navigation';
import { workspaceMeOptions } from '../../queries/shell/shell';

/**
 * What the frame knows about the signed-in person and the shown page: the
 * persona, their screens and navigation, and the page the active pane shows.
 * Every read is gated, so a missing backend leaves the frame empty, not blank.
 */
export function useShell() {
  const me = useQuery(() => workspaceMeOptions());
  const data = () => (queryReadyGate(me) ? me.data : undefined);
  const persona = () => data()?.persona;
  const screens = (): ScreenId[] => {
    const d = data();
    return d ? screensOf(d.persona, d.screens) : [];
  };
  const nav = () => {
    const d = data();
    return d ? navFor(d.persona, d.screens) : undefined;
  };
  const page = useCurrentWorkspacePage();
  const activeScreen = () => screenForPage(page())?.id;
  return {
    me,
    data,
    persona,
    screens,
    nav,
    page,
    activeScreen,
    openPage: useOpenWorkspacePage(),
    stage: () => {
      const p = persona();
      return p ? usesStage(p) : false;
    },
    /**
     * The workplace (team bar, island, screen layouts) frames level-1 pages and
     * the app's own views; the IT's pages have none, like the original's `/it`.
     */
    workplace: () => {
      const current = page();
      return (
        current === undefined ||
        (LEVEL_1_PAGES as readonly string[]).includes(current)
      );
    },
  };
}

export type Shell = ReturnType<typeof useShell>;
