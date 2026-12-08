/**
 * The Demo button and the overview it opens, over the real panel, overview
 * and card model with `@ui` parts; the router, the demo world, the agent and
 * the shell's actions are stood in. The button opens the large overview with
 * the language still in view, the cards open what they show, the Options
 * tab keeps the earlier controls, and a phone gets one card per row.
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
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
vi.mock('../settings/access', () => ({ demoShows: () => true }));
vi.mock('../settings/section', () => ({
  DemoSettingsSection: () => <div data-testid="demo-settings" />,
}));
vi.mock('../settings/state', () => ({
  takeDemoSettingsReopen: () => state.reopen,
}));
vi.mock('../store/current', () => ({
  getDemoStore: () => ({ ready: Promise.resolve() }),
}));
vi.mock('./brand-select', () => ({ BrandSelect: () => <div /> }));
vi.mock('./actions', () => ({
  demoSignedIn: () => true,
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
    run: vi.fn(),
    busy: () => false,
  };
  return shell;
}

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

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
  vi.stubGlobal('scrollTo', vi.fn());
  state.touch = false;
  state.mobile = false;
  state.reopen = false;
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ version: 1, shots: [] }))
  );
});

afterEach(() => {
  cleanup();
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
      'features',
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

  it('narrows the cards by search and by section', () => {
    const shell = mount();
    shell.openPanel();
    const search = screen.getByRole('searchbox', { name: 'Search the demo' });
    fireEvent.input(search, { target: { value: 'photoshop' } });
    const shown = [
      ...document.querySelectorAll<HTMLElement>('[data-overview-card]'),
    ].map((element) => element.dataset.overviewCard);
    expect(shown).toEqual(['file-photoshop']);
    fireEvent.input(search, { target: { value: '' } });
    fireEvent.click(screen.getByRole('radio', { name: 'File types' }));
    expect(
      [...document.querySelectorAll<HTMLElement>('[data-overview-card]')].every(
        (element) => element.dataset.overviewSection === 'files'
      )
    ).toBe(true);
  });
});

describe('overview cards', () => {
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

  it('run the shell’s own options', () => {
    const shell = mount();
    shell.openPanel();
    press('option-reset');
    expect(shell.confirmReset).toHaveBeenCalled();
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
    const grid = pdf.closest<HTMLElement>('[data-overview-group] .grid')!;
    expect(grid.className).toContain('grid-cols-1');
    expect(grid.className).not.toContain('sm:grid-cols-2');
  });
});
