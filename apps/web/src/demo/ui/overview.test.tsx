/**
 * The Demo button and the overview it opens, over the real panel, overview
 * and card model with `@ui` parts; the router, the demo world, the agent and
 * the shell's actions are stood in. The button opens the large overview with
 * the language still in view, the cards open what they show, the Options
 * tab keeps the earlier controls, and a phone gets one card per row. The
 * Modules section switches parts of the app over a stand-in choice.
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@solidjs/testing-library';
import { createSignal, type JSX, type ParentProps, Show } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  touch: false,
  mobile: false,
  navigate: vi.fn(),
  favoriteRoute: vi.fn(),
  agentCallRoute: vi.fn(),
  runTour: vi.fn(async () => ({ ok: true })),
  openAgentPanel: vi.fn(),
  playLiveSequence: vi.fn(),
  reopen: false,
  reopenTab: 'options' as 'options' | 'overview',
  resetDemoData: vi.fn(async () => undefined),
  look: {
    ui: 'macro',
    brand: 'macro',
    theme: 'light',
    logo: 'workspace',
    focus: 'classic',
    world: 'alpenblick',
  } as Record<string, string | undefined>,
  applyLookLive: vi.fn(),
}));

vi.mock('@core/mobile/isTouchDevice', () => ({
  isTouchDevice: () => state.touch,
}));
vi.mock('@core/mobile/isMobile', () => ({ isMobile: () => state.mobile }));
// The sheet's own motion needs layout jsdom lacks; it is shown while open.
vi.mock('@components/app/mobile/MobileDrawer', () => {
  const Pass = (props: ParentProps) => <>{props.children}</>;
  const MobileDrawer = (props: ParentProps<{ open: boolean }>) => (
    <Show when={props.open}>{props.children}</Show>
  );
  MobileDrawer.Portal = Pass;
  MobileDrawer.Overlay = () => null;
  MobileDrawer.Handle = () => null;
  MobileDrawer.ScrollBody = Pass;
  MobileDrawer.KeyboardFooter = Pass;
  MobileDrawer.Content = (
    props: ParentProps<{ targetHeight?: number; maxHeight?: number }> &
      JSX.HTMLAttributes<HTMLDivElement>
  ) => (
    <div data-demo-panel data-sheet-height={props.targetHeight}>
      {props.children}
    </div>
  );
  MobileDrawer.Title = (props: ParentProps) => <h2>{props.children}</h2>;
  MobileDrawer.Description = (props: ParentProps) => <p>{props.children}</p>;
  return { MobileDrawer };
});
vi.mock('@solidjs/router', () => ({ useNavigate: () => state.navigate }));
vi.mock('@queries/auth/user-language', () => ({
  useSetUserLanguageMutation: () => ({ mutateAsync: vi.fn() }),
}));
vi.mock('../gallery/open-target', () => ({
  favoriteRoute: state.favoriteRoute,
  agentCallRoute: state.agentCallRoute,
}));
vi.mock('../agent/ui/context', () => ({
  useOfferedLiveAgent: () => ({
    runTour: state.runTour,
    openPanel: state.openAgentPanel,
  }),
}));
vi.mock('../settings/access', async (original) => ({
  ...(await original<object>()),
  demoShows: () => true,
}));
vi.mock('../finance/enabled', () => ({ financeEnabled: true }));
vi.mock('../settings/section', () => ({
  DemoSettingsSection: () => <div data-testid="demo-settings" />,
}));
// The choice of parts, in memory: the Modules section reads and switches it.
vi.mock('../settings/state', async () => {
  const { createSignal } = await import('solid-js');
  const { withPartShown } = await import('../settings/parts');
  const [hidden, setHidden] = createSignal<readonly string[]>([]);
  return {
    takeDemoSettingsReopen: () => state.reopen,
    demoSettingsReopenTab: () => state.reopenTab,
    demoChoice: () => ({ hidden: hidden() }),
    demoReloadPending: () => false,
    setDemoPartShown: vi.fn((id: string, shown: boolean) =>
      setHidden((list) => withPartShown(list, id, shown))
    ),
    resetDemoChoice: vi.fn(() => setHidden([])),
  };
});
vi.mock('../store/current', () => ({
  getDemoStore: () => ({ ready: Promise.resolve() }),
}));
vi.mock('./brand-select', () => ({ BrandSelect: () => <div /> }));
// What the preview shows, and the in-place switch, are driven by the test.
vi.mock('./dock-look', () => ({
  readLookState: () => state.look,
  applyLookLive: state.applyLookLive,
  worldOfBrand: (brand: string) => (brand === 'kira' ? 'kira' : 'alpenblick'),
}));
vi.mock('../studio/engine', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useBrandStudio: () => ({ activeKit: () => ({ id: 'macro-original' }) }),
}));
vi.mock('./actions', () => ({
  demoSignedIn: () => true,
  resetDemoData: state.resetDemoData,
  restartOnboarding: vi.fn(),
  showSignIn: vi.fn(),
  switchLanguageSignedOut: vi.fn(),
}));
vi.mock('./live-events', () => ({
  liveEventAvailable: () => true,
  playLiveEvent: vi.fn(),
  playLiveSequence: state.playLiveSequence,
  slotEvents: () => [],
}));

import { KIRA_PACK } from '../seed/world/kira';
import { setDemoWorldOmissions } from '../settings/access';
import { resetDemoChoice, setDemoPartShown } from '../settings/state';
import { type DemoShellApi, DemoShellContext } from './context';
import { DemoPanel } from './panel';

function fakeShell() {
  const [open, setOpen] = createSignal(false);
  const [docked, setDocked] = createSignal(false);
  const shell: DemoShellApi = {
    openPanel: () => {
      setDocked(false);
      setOpen(true);
    },
    closePanel: () => {
      setDocked(false);
      setOpen(false);
    },
    panelOpen: open,
    panelDocked: () => open() && docked(),
    dockPanel: () => {
      setOpen(true);
      setDocked(true);
    },
    undockPanel: () => setDocked(false),
    openGuide: vi.fn(),
    closeGuide: vi.fn(),
    showChapter: vi.fn(),
    activeChapter: () => undefined,
    stopChapter: vi.fn(),
    guideSeen: () => [],
    resetGuide: vi.fn(),
    openAbout: vi.fn(),
    openStart: vi.fn(),
    confirmReset: vi.fn(),
    run: vi.fn((action: () => Promise<unknown>) => action()),
    busy: () => false,
  };
  return shell;
}

/**
 * Docking, reloading and mounting the whole overview again take several
 * seconds in jsdom, more on a busy machine.
 */
const SLOW_TEST_MS = 40_000;

function mount(shell = fakeShell()) {
  render(() => (
    <DemoShellContext.Provider value={shell}>
      <DemoPanel launcherShown />
    </DemoShellContext.Provider>
  ));
  return shell;
}

function card(id: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(
    `[data-overview-card="${id}"]`
  );
  if (!found) throw new Error(`no card ${id}`);
  return found;
}

function press(id: string) {
  const button = card(id).querySelector<HTMLElement>('[data-overview-action]');
  if (!button) throw new Error(`no button on ${id}`);
  fireEvent.click(button);
}

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

/** An observer the test drives: `intersect` says which sections are in view. */
class IntersectionObserverStub {
  static live: IntersectionObserverStub[] = [];
  readonly targets = new Set<Element>();
  constructor(private callback: IntersectionObserverCallback) {
    IntersectionObserverStub.live.push(this);
  }
  observe(target: Element) {
    this.targets.add(target);
  }
  unobserve(target: Element) {
    this.targets.delete(target);
  }
  disconnect() {
    this.targets.clear();
  }
  fire(entries: { id: string; isIntersecting: boolean }[]) {
    this.callback(
      entries.flatMap(({ id, isIntersecting }) => {
        const target = [...this.targets].find(
          (each) => each.getAttribute('data-view-section') === id
        );
        return target ? [{ target, isIntersecting }] : [];
      }) as IntersectionObserverEntry[],
      this as unknown as IntersectionObserver
    );
  }
}

function intersect(id: string) {
  const observer = IntersectionObserverStub.live.at(-1);
  if (!observer) throw new Error('nothing observed');
  observer.fire([{ id, isIntersecting: true }]);
}

function groups(): string[] {
  return [
    ...document.querySelectorAll<HTMLElement>('[data-overview-group]'),
  ].map((element) => element.dataset.overviewGroup ?? '');
}

function grid(section: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(
    `[data-overview-group="${section}"] [data-overview-grid]`
  );
  if (!found) throw new Error(`no grid in ${section}`);
  return found;
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
  vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
  IntersectionObserverStub.live = [];
  localStorage.clear();
  sessionStorage.clear();
  state.look = {
    ui: 'macro',
    brand: 'macro',
    theme: 'light',
    logo: 'workspace',
    focus: 'classic',
    world: 'alpenblick',
  };
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('scrollTo', vi.fn());
  state.touch = false;
  state.mobile = false;
  state.reopen = false;
  state.reopenTab = 'options';
  resetDemoChoice();
  setDemoWorldOmissions();
  vi.stubGlobal('innerWidth', 1440);
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ version: 1, shots: [] }))
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('the Demo button', () => {
  it('opens the large overview with the language in view and every section', () => {
    mount();
    expect(document.querySelector('[data-demo-overview]')).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: 'Open the demo controls' })
    );
    expect(document.querySelector('[data-demo-panel]')).not.toBeNull();
    expect(document.querySelector('[data-demo-overview]')).not.toBeNull();
    expect(screen.getByRole('group', { name: 'Language' })).toBeTruthy();
    for (const group of [
      'modules',
      'features',
      'dashboards',
      'files',
      'brands',
      'variants',
      'start',
      'logo',
      'options',
    ]) {
      expect(
        document.querySelector(`[data-overview-group="${group}"]`)
      ).not.toBeNull();
    }
    // Every card shows a shot or the neutral placeholder.
    expect(
      card('file-pdf').querySelector('[data-gallery-placeholder]')
    ).not.toBeNull();
    // Not on the hosted site: no original Warmthunder copy.
    expect(
      document.querySelector(
        '[data-overview-card="variant-warmthunder-original"]'
      )
    ).toBeNull();
  });

  it('leaves out Fintaro’s looks and finance page in the Kira brand’s world', () => {
    const shell = mount();
    shell.openPanel();
    expect(card('kits-macro-fintaro-light')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Finance' })).toBeTruthy();

    setDemoWorldOmissions(KIRA_PACK.omits);
    expect(
      document.querySelector('[data-overview-card*="fintaro"]')
    ).toBeNull();
    expect(card('kits-macro-kira-light')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Finance' })).toBeNull();
  });

  it('keeps the earlier controls on the Options tab', () => {
    const shell = mount();
    shell.openPanel();
    fireEvent.click(screen.getByRole('radio', { name: 'Options' }));
    expect(document.querySelector('[data-demo-options]')).not.toBeNull();
    expect(screen.getByTestId('demo-settings')).toBeTruthy();
    expect(screen.getByText('Reset demo data')).toBeTruthy();
    expect(document.querySelector('[data-demo-overview]')).toBeNull();
  });

  it('reopens on the Options tab after a settings reload, then on the overview', async () => {
    state.reopen = true;
    const shell = mount();
    await vi.waitFor(() =>
      expect(document.querySelector('[data-demo-options]')).not.toBeNull()
    );
    expect(screen.getByTestId('demo-settings')).toBeTruthy();
    shell.closePanel();
    shell.openPanel();
    expect(document.querySelector('[data-demo-overview]')).not.toBeNull();
    expect(document.querySelector('[data-demo-options]')).toBeNull();
  });

  it('reopens on the overview after a reload a module switch asked for', async () => {
    state.reopen = true;
    state.reopenTab = 'overview';
    mount();
    await vi.waitFor(() =>
      expect(document.querySelector('[data-demo-overview]')).not.toBeNull()
    );
    expect(document.querySelector('[data-module-section]')).not.toBeNull();
  });

  it('narrows the cards by search', () => {
    const shell = mount();
    shell.openPanel();
    const search = screen.getByRole('searchbox', { name: 'Search the demo' });
    fireEvent.input(search, { target: { value: 'photoshop' } });
    const shown = [
      ...document.querySelectorAll<HTMLElement>('[data-overview-card]'),
    ].map((element) => element.dataset.overviewCard);
    expect(shown).toEqual(['file-photoshop']);
  });
});

function moduleCard(id: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(
    `[data-module-section] [data-module-card="${id}"]`
  );
  if (!found) throw new Error(`no module ${id}`);
  return found;
}

function moduleIds(): string[] {
  return [
    ...document.querySelectorAll<HTMLElement>(
      '[data-module-section] [data-module-card]'
    ),
  ].map((element) => element.dataset.moduleCard ?? '');
}

function switchModule(id: string) {
  const input = moduleCard(id).querySelector<HTMLInputElement>(
    '[data-module-switch] input'
  );
  if (!input) throw new Error(`no switch on ${id}`);
  fireEvent.click(input);
}

function activeCount(): string {
  return document.querySelector('[data-module-count]')?.textContent ?? '';
}

describe('the Modules section', { timeout: SLOW_TEST_MS }, () => {
  function open() {
    const shell = mount();
    shell.openPanel();
    return shell;
  }

  it('shows every module grouped like the parts, with icon, hint and a switch', () => {
    open();
    const groupsShown = [
      ...document.querySelectorAll<HTMLElement>('[data-module-group]'),
    ].map((element) => element.dataset.moduleGroup);
    // The demo's own parts need the demo tools, which this page has not.
    expect(groupsShown).toEqual(['start', 'navigation', 'ai', 'integrations']);
    const mail = moduleCard('mail');
    expect(mail.textContent).toContain('Email');
    expect(mail.querySelector('[data-module-switch]')).not.toBeNull();
    expect(mail.hasAttribute('data-module-on')).toBe(true);
    // Without its screenshot a module shows its icon on a tile.
    expect(
      moduleCard('connect-tools').querySelector('[data-module-icon-tile]')
    ).not.toBeNull();
    const total = moduleIds().length;
    const on = document.querySelectorAll(
      '[data-module-section] [data-module-card][data-module-on]'
    ).length;
    expect(activeCount()).toBe(`${on} of ${total} active`);
  });

  it('switches a module with the same choice as Tailor the demo and keeps it dimmed', () => {
    open();
    const before = activeCount();
    switchModule('mail');
    expect(setDemoPartShown).toHaveBeenCalledWith('mail', false, 'overview');
    expect(moduleCard('mail').hasAttribute('data-module-on')).toBe(false);
    expect(moduleCard('mail').querySelector('.grayscale')).not.toBeNull();
    expect(activeCount()).not.toBe(before);
    switchModule('mail');
    expect(moduleCard('mail').hasAttribute('data-module-on')).toBe(true);
    expect(activeCount()).toBe(before);
  });

  it('filters by All, On and Off and resets to the original', () => {
    open();
    switchModule('calendar');
    const bar = document.querySelector<HTMLElement>('[data-module-bar]')!;
    fireEvent.click(within(bar).getByRole('radio', { name: /^Off\b/ }));
    const off = moduleIds();
    expect(off).toContain('calendar');
    expect(off).not.toContain('mail');
    fireEvent.click(within(bar).getByRole('radio', { name: /^On\b/ }));
    expect(moduleIds()).toContain('mail');
    expect(moduleIds()).not.toContain('calendar');
    fireEvent.click(within(bar).getByRole('radio', { name: /^All\b/ }));
    expect(moduleIds()).toContain('calendar');
    fireEvent.click(document.querySelector('[data-module-reset]')!);
    expect(resetDemoChoice).toHaveBeenLastCalledWith('overview');
    expect(moduleCard('calendar').hasAttribute('data-module-on')).toBe(true);
  });

  it('lists the modules one per row with the overview list, and keeps it', () => {
    open();
    expect(document.querySelector('[data-module-grid]')).not.toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(document.querySelector('[data-module-list]')).not.toBeNull();
    expect(document.querySelector('[data-module-grid]')).toBeNull();
    cleanup();
    open();
    expect(document.querySelector('[data-module-list]')).not.toBeNull();
  });

  it('finds modules by the overview search', () => {
    open();
    const search = screen.getByRole('searchbox', { name: 'Search the demo' });
    fireEvent.input(search, { target: { value: 'calendar' } });
    expect(moduleIds()).toContain('calendar');
    expect(moduleIds()).not.toContain('mail');
  });

  it('opens the preview from the picture, with Live off while the module is off', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Preview of Email' }));
    const preview = document.querySelector('[data-module-preview="mail"]');
    expect(preview).not.toBeNull();
    expect(document.querySelector('[data-module-live-reason]')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Live' }));
    const frame = document.querySelector<HTMLIFrameElement>(
      '[data-module-live="mail"] iframe'
    );
    expect(frame?.src).toContain('demo-frame=desktop');
    expect(frame?.src).toContain('demo-clean');
    expect(frame?.src).toContain('#/mail');
    // Switched off in the dialog: back to the screenshot, Live explained.
    const dialogSwitch = document.querySelector<HTMLInputElement>(
      '[data-module-preview] [data-module-switch] input'
    );
    fireEvent.click(dialogSwitch!);
    expect(document.querySelector('[data-module-live] iframe')).toBeNull();
    expect(document.querySelector('[data-module-live-reason]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(document.querySelector('[data-module-preview]')).toBeNull();
  });

  it('opens a module in Macro from the preview', () => {
    open();
    fireEvent.click(
      screen.getByRole('button', { name: 'Preview of Calendar' })
    );
    fireEvent.click(document.querySelector('[data-module-open]')!);
    expect(state.navigate).toHaveBeenCalledWith('/calendar');
  });

  it('opens the same preview as a sheet from a tap on a phone', () => {
    state.touch = true;
    state.mobile = true;
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Preview of Email' }));
    expect(
      document.querySelector('[data-module-preview="mail"]')
    ).not.toBeNull();
    expect(document.querySelector('[data-module-hover]')).toBeNull();
  });
});

describe('overview cards', { timeout: SLOW_TEST_MS }, () => {
  it('open a feature in Macro and close the overview', () => {
    const shell = mount();
    shell.openPanel();
    press('feature-studio-fonts');
    expect(state.navigate).toHaveBeenCalledWith('/branding-studio/typography');
    expect(shell.panelOpen()).toBe(false);
  });

  it('open a feature beside the window, which docks on the right and stays', () => {
    const shell = mount();
    shell.openPanel();
    const beside = card('feature-studio-fonts').querySelector<HTMLElement>(
      '[data-overview-beside]'
    );
    if (!beside) throw new Error('no Beside button');
    fireEvent.click(beside);
    expect(state.navigate).toHaveBeenCalledWith('/branding-studio/typography');
    expect(shell.panelOpen()).toBe(true);
    expect(shell.panelDocked()).toBe(true);
    expect(document.querySelector('aside[data-demo-dock]')).not.toBeNull();
    expect(document.documentElement.hasAttribute('data-demo-dock')).toBe(true);
    // Docked, the cards keep the window beside the screen they open.
    expect(
      card('feature-studio-fonts').querySelector('[data-overview-beside]')
    ).toBeNull();
    state.navigate.mockClear();
    press('file-pdf');
    expect(shell.panelDocked()).toBe(true);
    // Expand puts the large window back.
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Show the demo as a large window again',
      })
    );
    expect(shell.panelDocked()).toBe(false);
    expect(document.documentElement.hasAttribute('data-demo-dock')).toBe(false);
    // Docking and expanding remount the whole overview, 150 cards each time.
  });

  it('offers Beside for screens, not for the booking simulator or over a kit, and for looks everywhere', () => {
    const shell = mount();
    shell.openPanel();
    const beside = (id: string) =>
      card(id).querySelector('[data-overview-beside]');
    expect(beside('feature-studio-fonts')).not.toBeNull();
    expect(beside('kits-macro-kira-dark')).not.toBeNull();
    // Three whole apps in frames: not a card to dock beside.
    expect(beside('feature-booking')).toBeNull();
    cleanup();
    // A narrow window still docks: as a sheet below the app.
    vi.stubGlobal('innerWidth', 1024);
    mount().openPanel();
    expect(beside('feature-studio-fonts')).not.toBeNull();
    cleanup();
    vi.stubGlobal('innerWidth', 1440);
    localStorage.setItem('macro-demo:world:ui-kit', 'warmthunder');
    mount().openPanel();
    // A route would leave the kit; a look keeps the preview in it.
    expect(beside('feature-studio-fonts')).toBeNull();
    expect(beside('kits-lotse-macro-dark')).not.toBeNull();
  });

  it('open the seeded favourite of a file kind, or say it is missing', () => {
    const shell = mount();
    shell.openPanel();
    state.favoriteRoute.mockReturnValueOnce('/pdf/abc');
    press('file-pdf');
    expect(state.favoriteRoute).toHaveBeenCalledWith(expect.anything(), 'pdf');
    expect(state.navigate).toHaveBeenCalledWith('/pdf/abc');

    shell.openPanel();
    state.favoriteRoute.mockReturnValueOnce(undefined);
    state.navigate.mockClear();
    press('file-figma');
    expect(state.navigate).not.toHaveBeenCalled();
  });

  it('start the agent tour and call the agent in its conversation', () => {
    const shell = mount();
    shell.openPanel();
    press('feature-agent-tour');
    expect(state.runTour).toHaveBeenCalled();

    shell.openPanel();
    state.agentCallRoute.mockReturnValueOnce('/channel/dm');
    press('feature-agent-call');
    expect(state.navigate).toHaveBeenCalledWith('/channel/dm');
  });

  it('offers Zusammen live only with its transport, and opens its start screen', async () => {
    const { liveTogetherRequest } = await import('../live-together/request');
    mount().openPanel();
    expect(
      document.querySelector('[data-overview-card="feature-live-together"]')
    ).toBeNull();
    cleanup();

    const live = window as unknown as { MacroLive?: { boot: null } };
    live.MacroLive = { boot: null };
    try {
      const shell = mount();
      shell.openPanel();
      press('feature-live-together');
      expect(liveTogetherRequest()?.screen).toBe('start');
      expect(shell.panelOpen()).toBe(false);
    } finally {
      delete live.MacroLive;
    }
  });

  it('run the shell’s own options', async () => {
    const shell = mount();
    shell.openPanel();
    // The reset asks over the overview, which stays open behind it.
    press('option-reset');
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(shell.confirmReset).not.toHaveBeenCalled();
    press('option-flags');
    expect(shell.openAbout).toHaveBeenCalledWith('flags');
    press('option-options');
    expect(document.querySelector('[data-demo-options]')).not.toBeNull();
  });

  it('apply a look by reloading into its link with the tools kept', () => {
    const assign = vi.fn();
    vi.stubGlobal('location', {
      ...window.location,
      href: 'http://localhost:3071/app/?demo-tools#/home',
      assign,
    });
    const shell = mount();
    shell.openPanel();
    press('kits-warmthunder-kira-dark');
    const url = new URL(assign.mock.calls[0]![0] as string);
    expect(url.searchParams.get('demo-ui')).toBe('warmthunder');
    expect(url.searchParams.get('demo-brand')).toBe('kira');
    expect(url.searchParams.get('demo-theme')).toBe('dark');
    expect(url.searchParams.has('demo-tools')).toBe(true);
  });
});

describe('the dock beside the live preview', { timeout: SLOW_TEST_MS }, () => {
  const DOCK_BUTTON = 'Show the demo beside the app, with a live preview';

  /** The docked frame; the closed dialog may keep its own Close button. */
  function dockAside(): HTMLElement {
    const aside = document.querySelector<HTMLElement>('aside[data-demo-dock]');
    if (!aside) throw new Error('not docked');
    return aside;
  }

  function lookButton(id: string): HTMLButtonElement {
    const button = card(id).querySelector<HTMLButtonElement>(
      '[data-overview-action]'
    );
    if (!button) throw new Error(`no button on ${id}`);
    return button;
  }

  it('docks from the header of the large window, with a handle, a size that is remembered and a close button', () => {
    const shell = mount();
    shell.openPanel();
    fireEvent.click(screen.getByRole('button', { name: DOCK_BUTTON }));
    expect(shell.panelDocked()).toBe(true);
    const root = document.documentElement;
    expect(root.getAttribute('data-demo-dock')).toBe('side');
    // The app narrows to the room the column leaves.
    expect(root.style.getPropertyValue('--demo-dock-width')).toBe('416px');
    const handle = screen.getByRole('separator', {
      name: 'Resize the demo column',
    });
    expect(handle.getAttribute('aria-valuenow')).toBe('416');
    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    expect(handle.getAttribute('aria-valuenow')).toBe('440');
    expect(root.style.getPropertyValue('--demo-dock-width')).toBe('440px');
    fireEvent.keyDown(handle, { key: 'ArrowLeft', shiftKey: true });
    expect(handle.getAttribute('aria-valuenow')).toBe('536');
    expect(JSON.parse(localStorage.getItem('macro-demo:dock') ?? '{}')).toEqual(
      {
        width: 536,
      }
    );
    fireEvent.keyDown(handle, { key: 'End' });
    expect(handle.getAttribute('aria-valuenow')).toBe('720');
    fireEvent.keyDown(handle, { key: 'Home' });
    expect(handle.getAttribute('aria-valuenow')).toBe('320');
    // The X closes the column and gives the page its width back.
    fireEvent.click(within(dockAside()).getByRole('button', { name: 'Close' }));
    expect(shell.panelOpen()).toBe(false);
    expect(root.hasAttribute('data-demo-dock')).toBe(false);
    expect(root.style.getPropertyValue('--demo-dock-width')).toBe('');
    // The next docking opens at the size the viewer left.
    shell.openPanel();
    fireEvent.click(screen.getByRole('button', { name: DOCK_BUTTON }));
    expect(
      screen
        .getByRole('separator', { name: 'Resize the demo column' })
        .getAttribute('aria-valuenow')
    ).toBe('320');
  });

  it('keeps the tab it was on and closes on Escape from inside the column', () => {
    const shell = mount();
    shell.openPanel();
    fireEvent.click(screen.getByRole('radio', { name: 'Options' }));
    fireEvent.click(screen.getByRole('button', { name: DOCK_BUTTON }));
    expect(shell.panelDocked()).toBe(true);
    expect(document.querySelector('[data-demo-options]')).not.toBeNull();
    fireEvent.keyDown(
      within(dockAside()).getByRole('button', { name: 'Close' }),
      {
        key: 'Escape',
      }
    );
    expect(shell.panelOpen()).toBe(false);
  });

  it('becomes a bottom sheet in a narrow window, which the app does not squeeze sideways for', () => {
    vi.stubGlobal('innerWidth', 1024);
    vi.stubGlobal('innerHeight', 800);
    const shell = mount();
    shell.openPanel();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Show the demo below the app, with a live preview',
      })
    );
    const root = document.documentElement;
    expect(root.getAttribute('data-demo-dock')).toBe('bottom');
    expect(root.style.getPropertyValue('--demo-dock-height')).toBe('400px');
    expect(root.style.getPropertyValue('--demo-dock-width')).toBe('');
    const handle = screen.getByRole('separator', {
      name: 'Resize the demo sheet',
    });
    expect(handle.getAttribute('aria-orientation')).toBe('horizontal');
    fireEvent.keyDown(handle, { key: 'ArrowUp' });
    expect(handle.getAttribute('aria-valuenow')).toBe('424');
    // On a phone the sheet is the dock too, not the full-height drawer.
    shell.closePanel();
    cleanup();
    state.touch = true;
    state.mobile = true;
    const phone = mount();
    phone.openPanel();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Show the demo below the app, with a live preview',
      })
    );
    expect(phone.panelDocked()).toBe(true);
    expect(document.documentElement.getAttribute('data-demo-dock')).toBe(
      'bottom'
    );
    expect(document.querySelector('[data-sheet-height]')).toBeNull();
  });

  it('marks the look on screen and leaves its button off', () => {
    const shell = mount();
    shell.openPanel();
    const active = card('kits-macro-macro-light');
    expect(active.hasAttribute('data-overview-active')).toBe(true);
    expect(active.querySelector('[data-overview-active-badge]')).not.toBeNull();
    expect(lookButton('kits-macro-macro-light').disabled).toBe(true);
    expect(
      card('kits-macro-macro-dark').hasAttribute('data-overview-active')
    ).toBe(false);
    expect(lookButton('kits-macro-macro-dark').disabled).toBe(false);
    expect(shell.panelOpen()).toBe(true);
  });

  it('switches the colour mode of the preview in place, with the column staying', () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    const shell = mount();
    shell.openPanel();
    fireEvent.click(screen.getByRole('button', { name: DOCK_BUTTON }));
    press('kits-macro-macro-dark');
    expect(state.applyLookLive).toHaveBeenCalledTimes(1);
    expect(state.applyLookLive.mock.calls[0]![0]).toMatchObject({
      id: 'kits-macro-macro-dark',
    });
    expect(assign).not.toHaveBeenCalled();
    expect(shell.panelDocked()).toBe(true);
    expect(
      document.documentElement.hasAttribute('data-demo-dock-applying')
    ).toBe(false);
  });

  it('reloads for a look that needs it, behind a shimmer, and docks again on the other side', async () => {
    const assign = vi.fn();
    vi.stubGlobal('location', {
      ...window.location,
      href: 'http://localhost:3071/app/?demo-tools#/home',
      assign,
    });
    const shell = mount();
    shell.openPanel();
    fireEvent.click(screen.getByRole('button', { name: DOCK_BUTTON }));
    press('kits-lotse-macro-light');
    expect(
      document.documentElement.hasAttribute('data-demo-dock-applying')
    ).toBe(true);
    expect(lookButton('kits-lotse-macro-light').textContent).toBe('Applying…');
    // The dock waits in this tab's storage for the reloaded page.
    expect(localStorage.getItem('macro-demo:dock-restore')).not.toBeNull();
    await vi.waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
    const url = new URL(assign.mock.calls[0]![0] as string);
    expect(url.searchParams.get('demo-ui')).toBe('lotse');

    // The reloaded page: a new shell, closed, docks itself again.
    cleanup();
    document.documentElement.removeAttribute('data-demo-dock-applying');
    const reloaded = mount();
    await vi.waitFor(() => expect(reloaded.panelDocked()).toBe(true));
    expect(document.querySelector('[data-demo-overview]')).not.toBeNull();
    expect(localStorage.getItem('macro-demo:dock-restore')).toBeNull();
  });

  it('Beside on a look docks the column and applies the look', () => {
    const shell = mount();
    shell.openPanel();
    const beside = card('kits-macro-macro-dark').querySelector<HTMLElement>(
      '[data-overview-beside]'
    );
    if (!beside) throw new Error('no Beside button on the look');
    fireEvent.click(beside);
    expect(shell.panelDocked()).toBe(true);
    expect(state.applyLookLive).toHaveBeenCalledTimes(1);
  });

  it('does not dock after a restore record has gone stale', async () => {
    localStorage.setItem(
      'macro-demo:dock-restore',
      JSON.stringify({ at: Date.now() - 120_000, tab: 'overview', scroll: 0 })
    );
    const shell = mount();
    await Promise.resolve();
    expect(shell.panelOpen()).toBe(false);
  });
});

describe('on a phone', () => {
  it('opens a full-height sheet with one card per row and the phone shot', () => {
    state.touch = true;
    state.mobile = true;
    const shell = mount();
    shell.openPanel();
    expect(
      document
        .querySelector('[data-demo-panel]')
        ?.getAttribute('data-sheet-height')
    ).toBe('100');
    expect(document.querySelector('[data-demo-overview]')).not.toBeNull();
    const pdf = card('file-pdf');
    expect(pdf.className).toContain('flex-row');
    expect(pdf.querySelector('[data-gallery-shot="phone"]')).not.toBeNull();
    const grid = pdf.closest<HTMLElement>('[data-overview-grid]')!;
    expect(grid.style.gridTemplateColumns).toBe('minmax(0, 1fr)');
  });
});

describe('the overview toolbar', () => {
  function open() {
    const shell = mount();
    shell.openPanel();
    return shell;
  }

  it('lists the sections modules first, then interfaces, features, dashboards, files and options', () => {
    open();
    expect(groups()).toEqual([
      'modules',
      'variants',
      'brands',
      'logo',
      'start',
      'features',
      'dashboards',
      'files',
      'options',
    ]);
    const chips = screen.getByRole('radiogroup', { name: 'Jump to section' });
    expect(
      chips.querySelectorAll('[role="radio"], input').length
    ).toBeGreaterThan(0);
    expect(screen.getByRole('radio', { name: /^File types/ })).toBeTruthy();
  });

  it('jumps to a section from its chip and follows the section in view', () => {
    open();
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('radio', { name: /^File types/ }));
    const files = document.querySelector('[data-overview-group="files"]');
    expect(
      (Element.prototype.scrollIntoView as ReturnType<typeof vi.fn>).mock
        .instances
    ).toContain(files);
    expect(
      (screen.getByRole('radio', { name: /^File types/ }) as HTMLInputElement)
        .checked
    ).toBe(true);
    // Scrolling on: the section that reaches the reading line takes over.
    vi.advanceTimersByTime(1000);
    vi.useRealTimers();
    intersect('options');
    expect(
      (screen.getByRole('radio', { name: /^Demo options/ }) as HTMLInputElement)
        .checked
    ).toBe(true);
  });

  it('folds a section from its heading and counts its cards', () => {
    open();
    const toggle = document.querySelector<HTMLElement>(
      '[data-overview-group="files"] [data-view-section-toggle]'
    )!;
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const count = document.querySelectorAll(
      '[data-overview-group="files"] [data-overview-card]'
    ).length;
    expect(count).toBeGreaterThan(5);
    expect(toggle.textContent).toContain(String(count));
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(
      document.querySelectorAll(
        '[data-overview-group="files"] [data-overview-card]'
      )
    ).toHaveLength(0);
    // A search still finds a card in a folded section.
    fireEvent.input(
      screen.getByRole('searchbox', { name: 'Search the demo' }),
      {
        target: { value: 'photoshop' },
      }
    );
    expect(
      document.querySelector('[data-overview-card="file-photoshop"]')
    ).not.toBeNull();
  });

  it('changes the card size, keeps it, and brings it back on the next opening', () => {
    const shell = open();
    expect(grid('files').style.gridTemplateColumns).toContain('260px');
    fireEvent.click(screen.getByRole('radio', { name: 'Large' }));
    expect(grid('files').style.gridTemplateColumns).toContain('400px');
    fireEvent.click(screen.getByRole('radio', { name: 'Small' }));
    expect(grid('files').style.gridTemplateColumns).toContain('150px');
    expect(card('file-pdf').querySelector('[data-overview-beside]')).toBeNull();
    shell.closePanel();
    cleanup();
    mount().openPanel();
    expect(grid('files').style.gridTemplateColumns).toContain('150px');
    expect(
      (screen.getByRole('radio', { name: 'Small' }) as HTMLInputElement).checked
    ).toBe(true);
  });

  it('lists the cards as plain rows with the same actions, and keeps the list', () => {
    const shell = open();
    fireEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(grid('files').getAttribute('role')).toBe('list');
    expect(grid('files').style.gridTemplateColumns).toBe('minmax(0, 1fr)');
    const pdf = card('file-pdf');
    expect(pdf.getAttribute('role')).toBe('listitem');
    expect(pdf.dataset.overviewSection).toBe('files');
    // One small desktop thumbnail, the title and the hint on one line.
    expect(pdf.querySelectorAll('[data-gallery-shot]')).toHaveLength(1);
    expect(
      pdf.querySelector('[data-gallery-placeholder="desktop"]')
    ).not.toBeNull();
    expect(
      pdf.querySelector('[data-slot="item-description"]')?.className
    ).toContain('truncate');
    // The card's own buttons: Beside, and the action that opens the file.
    expect(pdf.querySelector('[data-overview-beside]')).not.toBeNull();
    state.favoriteRoute.mockReturnValueOnce('/pdf/demo-pdf');
    press('file-pdf');
    expect(state.navigate).toHaveBeenCalledWith('/pdf/demo-pdf');
    expect(
      JSON.parse(localStorage.getItem('macro-demo:overview-view')!).size
    ).toBe('list');
    shell.closePanel();
    cleanup();
    mount().openPanel();
    expect(card('file-pdf').getAttribute('role')).toBe('listitem');
    expect(
      (screen.getByRole('radio', { name: 'List' }) as HTMLInputElement).checked
    ).toBe(true);
    // Reset view brings the medium cards back.
    fireEvent.click(document.querySelector('[data-view-reset]')!);
    expect(grid('files').getAttribute('role')).toBeNull();
    expect(grid('files').style.gridTemplateColumns).toContain('260px');
  });

  it('marks the look on screen in the list as on the card', () => {
    open();
    fireEvent.click(screen.getByRole('radio', { name: 'List' }));
    const active = card('kits-macro-macro-light');
    expect(active.getAttribute('role')).toBe('listitem');
    expect(active.hasAttribute('data-overview-active')).toBe(true);
    expect(active.getAttribute('aria-current')).toBe('true');
    expect(active.querySelector('[data-overview-active-badge]')).not.toBeNull();
    expect(
      active.querySelector<HTMLButtonElement>('[data-overview-action]')
        ?.disabled
    ).toBe(true);
  });

  it('resets the view and leaves the demo data to its own confirmed action', () => {
    open();
    fireEvent.click(screen.getByRole('radio', { name: 'Large' }));
    fireEvent.click(
      document.querySelector<HTMLElement>(
        '[data-overview-group="features"] [data-view-section-toggle]'
      )!
    );
    fireEvent.input(
      screen.getByRole('searchbox', { name: 'Search the demo' }),
      {
        target: { value: 'pdf' },
      }
    );
    fireEvent.click(document.querySelector('[data-view-reset]')!);
    expect(
      (
        screen.getByRole('searchbox', {
          name: 'Search the demo',
        }) as HTMLInputElement
      ).value
    ).toBe('');
    expect(grid('files').style.gridTemplateColumns).toContain('260px');
    expect(
      document
        .querySelector(
          '[data-overview-group="features"] [data-view-section-toggle]'
        )
        ?.getAttribute('aria-expanded')
    ).toBe('true');
    expect(state.resetDemoData).not.toHaveBeenCalled();
    expect(
      JSON.parse(localStorage.getItem('macro-demo:overview-view')!)
    ).toMatchObject({
      size: 'medium',
      collapsed: [],
    });
  });

  it('asks before resetting the demo data, and Cancel leaves the overview open', async () => {
    const shell = open();
    fireEvent.click(document.querySelector('[data-view-reset-demo]')!);
    expect(state.resetDemoData).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    // The shell's own confirmation would have closed the panel first.
    expect(shell.confirmReset).not.toHaveBeenCalled();
    expect(shell.panelOpen()).toBe(true);
    expect(document.querySelector('[data-demo-overview]')).not.toBeNull();
    expect(state.resetDemoData).not.toHaveBeenCalled();
    fireEvent.click(document.querySelector('[data-view-reset-demo]')!);
    fireEvent.click(await screen.findByRole('button', { name: 'Reset' }));
    await vi.waitFor(() =>
      expect(state.resetDemoData).toHaveBeenCalledTimes(1)
    );
    expect(shell.run).toHaveBeenCalledTimes(1);
  });

  it('jumps again when the chip of the section in view is pressed', () => {
    open();
    const scroll = Element.prototype.scrollIntoView as ReturnType<typeof vi.fn>;
    const chip = screen.getByRole('radio', { name: /^File types/ });
    const label = chip.closest('[role="group"]')!.querySelector('label')!;
    fireEvent.click(label);
    expect(scroll).toHaveBeenCalledTimes(1);
    expect((chip as HTMLInputElement).checked).toBe(true);
    // The chip is already selected: the radio group says nothing, the jump
    // still scrolls back to the section.
    fireEvent.click(label);
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it('folds and opens every section at once', () => {
    open();
    fireEvent.click(document.querySelector('[data-view-toggle-all]')!);
    expect(document.querySelectorAll('[data-overview-card]')).toHaveLength(0);
    expect(groups()).toHaveLength(9);
    fireEvent.click(document.querySelector('[data-view-toggle-all]')!);
    expect(
      document.querySelectorAll('[data-overview-card]').length
    ).toBeGreaterThan(50);
  });
});

describe('the overview toolbar on a phone', () => {
  it('takes the three sizes as two columns, a list and one large card per row', () => {
    state.touch = true;
    state.mobile = true;
    mount().openPanel();
    expect(grid('files').style.gridTemplateColumns).toBe('minmax(0, 1fr)');
    expect(card('file-pdf').className).toContain('flex-row');
    fireEvent.click(screen.getByRole('radio', { name: 'Small' }));
    expect(grid('files').style.gridTemplateColumns).toBe(
      'repeat(2, minmax(0, 1fr))'
    );
    expect(card('file-pdf').className).not.toContain('flex-row');
    fireEvent.click(screen.getByRole('radio', { name: 'Large' }));
    expect(grid('files').style.gridTemplateColumns).toBe('minmax(0, 1fr)');
    expect(card('file-pdf').className).not.toContain('flex-row');
    // Only the chips are the sticky bar; the search and the controls scroll.
    expect(
      document.querySelector('[data-view-bar] [data-view-controls]')
    ).toBeNull();
    expect(
      document.querySelector('[data-view-bar] input[type="search"]')
    ).toBeNull();
    expect(
      document.querySelector('[data-view-phone-controls] [data-view-controls]')
    ).not.toBeNull();
    expect(
      document.querySelector('[data-view-phone-controls] input[type="search"]')
    ).not.toBeNull();
  });

  it('keeps the list one row per card, with the desktop thumbnail', () => {
    state.touch = true;
    state.mobile = true;
    mount().openPanel();
    fireEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(grid('files').style.gridTemplateColumns).toBe('minmax(0, 1fr)');
    const pdf = card('file-pdf');
    expect(pdf.getAttribute('role')).toBe('listitem');
    expect(
      pdf.querySelector('[data-gallery-placeholder="desktop"]')
    ).not.toBeNull();
    expect(pdf.querySelector('[data-overview-action]')?.className).toContain(
      'min-h-11'
    );
  });

  it('gives the card buttons a 44px target on touch', () => {
    state.touch = true;
    state.mobile = true;
    mount().openPanel();
    const action = card('file-pdf').querySelector('[data-overview-action]');
    expect(action?.className).toContain('min-h-11');
    expect(document.querySelector('[data-view-reset]')?.className).toContain(
      'min-h-11'
    );
  });
});
