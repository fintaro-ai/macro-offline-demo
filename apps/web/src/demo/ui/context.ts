import { createContext, useContext } from 'solid-js';

export type AboutTab = 'overview' | 'pull-requests' | 'flags';

/** What the shell's parts ask of the shell: open surfaces, run actions. */
export type DemoShellApi = {
  openPanel(): void;
  closePanel(): void;
  panelOpen(): boolean;
  /** Whether the open panel sits docked on the right (desktop). */
  panelDocked(): boolean;
  /** Shrinks the panel to a column on the right; the app stays live beside it. */
  dockPanel(): void;
  /** Brings the docked panel back as the large dialog. */
  undockPanel(): void;
  /** Opens the guide's chapter list, with `chapterId` expanded. */
  openGuide(chapterId?: string): void;
  closeGuide(): void;
  /** Goes to a chapter's screen and points at its controls. */
  showChapter(chapterId: string): void;
  /** The chapter whose controls are highlighted right now. */
  activeChapter(): string | undefined;
  stopChapter(): void;
  guideSeen(): readonly string[];
  resetGuide(): void;
  openAbout(tab?: AboutTab): void;
  openStart(): void;
  confirmReset(): void;
  /**
   * Runs an action that ends in a reload (restart, reset, language): the
   * controls wait meanwhile and a failure is reported.
   */
  run(action: () => Promise<unknown>): void;
  busy(): boolean;
};

export const DemoShellContext = createContext<DemoShellApi>();

export function useDemoShell(): DemoShellApi {
  const shell = useContext(DemoShellContext);
  if (!shell) throw new Error('useDemoShell needs the demo shell above it');
  return shell;
}
