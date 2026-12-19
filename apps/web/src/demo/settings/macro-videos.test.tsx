/**
 * The "Macro videos" part (`tutorial-videos`): switching it hides and shows
 * every entry point of Macro's tutorial videos in a demo build, without a
 * reload, and the presets that drop setup noise hide it.
 */
import { cleanup, render } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import de from '../../lib/i18n/locales/de';
import en from '../../lib/i18n/locales/en';

vi.mock('@app/demo/mode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@app/demo/mode')>()),
  DEMO_MODE: true,
}));
vi.mock('@app/lib/analytics', () => ({ analytics: { track: vi.fn() } }));
vi.mock('@core/context/channels', () => ({
  useChannelDirectory: () => ({ channels: () => [], complete: () => true }),
}));
vi.mock('@core/context/user', () => ({
  useUserId: () => () => 'macro|demo-user',
}));
vi.mock('@components/app/split-layout/layout', () => ({
  useSplitLayout: () => ({ openWithSplit: vi.fn() }),
}));

// A desktop pointer: `isTouchDevice()` reads `(pointer: coarse)` when its
// module loads, and touch devices never show tutorials.
vi.hoisted(() => {
  window.matchMedia = (query: string) =>
    ({
      media: query,
      matches: false,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
});

const { TutorialPill, TutorialRow, TutorialSidebarItem } = await import(
  '../../features/video-tutorials/views/BlockTutorial'
);
const { demoShows } = await import('./access');
const { DEMO_PRESETS, ORIGINAL_PRESET_ID, demoPreset } = await import(
  './presets'
);
const { demoPart } = await import('./parts');
const { applyDemoPreset, resetDemoChoice, setDemoPartShown } = await import(
  './state'
);

const PART = 'tutorial-videos';

/** Every kind of entry the tutorial feature renders. */
function Entries() {
  return (
    <>
      <TutorialRow tutorial="mail" />
      <TutorialPill tutorial="forms" />
      <TutorialSidebarItem tutorial="calendar" />
    </>
  );
}

/** Each entry opens the video dialog; the sidebar item is not a plain button. */
const entries = () => [
  ...document.querySelectorAll('[aria-haspopup="dialog"]'),
];

beforeEach(() => {
  localStorage.clear();
  resetDemoChoice();
});

afterEach(() => {
  cleanup();
  resetDemoChoice();
});

describe('Macro videos part', () => {
  it('is named Macro videos in English and Macro-Videos in German', () => {
    const part = demoPart(PART);
    expect(part?.labelKey).toBe('demoSettings.tutorialVideos');
    expect(part?.shownByDefault).toBe(true);
    expect(part?.apply).toEqual({ direct: true });
    expect(en.demoSettings.tutorialVideos).toBe('Macro videos');
    expect(de.demoSettings?.tutorialVideos).toBe('Macro-Videos');
    expect(en.demoSettings.tutorialVideosHint).toMatch(/More videos/);
    expect(de.demoSettings?.tutorialVideosHint).toMatch(/Weitere Videos/);
  });

  it('shows every video entry by default, as Macro does', () => {
    render(() => <Entries />);
    expect(demoShows(PART)).toBe(true);
    expect(entries()).toHaveLength(3);
  });

  it('removes every video entry when off and brings them back when on', () => {
    render(() => <Entries />);
    expect(entries()).toHaveLength(3);

    setDemoPartShown(PART, false);
    expect(demoShows(PART)).toBe(false);
    expect(entries()).toHaveLength(0);
    expect(document.querySelector('video')).toBeNull();

    setDemoPartShown(PART, true);
    expect(entries()).toHaveLength(3);
  });

  it('is hidden by the presets that drop setup noise, shown by the original', () => {
    for (const id of [
      'sales',
      'communication',
      'minimal',
      'dashboards',
      'synclogin',
    ]) {
      expect(demoPreset(id)?.hidden, id).toContain(PART);
    }
    expect(demoPreset(ORIGINAL_PRESET_ID)?.hidden).not.toContain(PART);
    expect(DEMO_PRESETS.map((preset) => preset.id)).toEqual([
      ORIGINAL_PRESET_ID,
      'sales',
      'communication',
      'minimal',
      'dashboards',
      'synclogin',
    ]);

    render(() => <Entries />);
    applyDemoPreset('minimal');
    expect(entries()).toHaveLength(0);
    applyDemoPreset(ORIGINAL_PRESET_ID);
    expect(entries()).toHaveLength(3);
  });
});
