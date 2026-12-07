import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CallContext, CallStep } from '../core/script';
import type { KeyLesson } from './shortcuts';
import { pressLessonSteps, settleShow, showKeysStep } from './steps';

/** What the show's tidy-up did to the page. */
const page = vi.hoisted(() => ({
  navigationShown: 0,
  panesClosed: 0,
  escapes: 0,
  layerOpen: false,
}));

vi.mock('./screen', () => ({
  clearFocus: () => {},
  closeLayers: async () => {},
  closeSecondPane: () => {
    page.panesClosed += 1;
  },
  SPLIT_MARK: '/~/',
  showNavigation: () => {
    page.navigationShown += 1;
  },
  wait: async () => {},
}));
vi.mock('./press', () => ({ pressHotkey: () => {} }));
vi.mock('../fx/cues', () => ({
  hideKeys: () => {},
  pressKeysCue: () => {},
  showKeys: () => {},
}));
vi.mock('../runtime/driver', () => ({
  openLayer: () => (page.layerOpen ? document.body : undefined),
}));
vi.mock('../runtime/events', () => ({
  pressKey: (key: string) => {
    if (key === 'Escape') page.escapes += 1;
  },
}));

const LESSON = {
  id: 'toggle-navigation',
  keys: ['cmd+.'],
  promptKey: 'demo.agentFailed',
} as unknown as KeyLesson;

const CONTEXT = { t: (key: string) => key } as unknown as CallContext;

/** Runs the lesson's key press, as the show does, so the show has pressed a key. */
async function pressLesson(options: { inLesson?: boolean } = {}) {
  if (options.inLesson) {
    await (showKeysStep(CONTEXT, LESSON) as CallStep).run(CONTEXT);
  }
  for (const step of pressLessonSteps(LESSON)) {
    await (step as CallStep).run(CONTEXT);
  }
}

describe('settleShow', () => {
  beforeEach(() => {
    settleShow('done');
    page.navigationShown = 0;
    page.panesClosed = 0;
    page.escapes = 0;
    page.layerOpen = false;
  });

  it('puts the page back after a show stopped half-way', async () => {
    await pressLesson({ inLesson: true });
    page.layerOpen = true;
    settleShow('stopped');
    expect(page).toMatchObject({
      navigationShown: 1,
      panesClosed: 1,
      escapes: 1,
    });
  });

  it('puts the page back after a show that failed', async () => {
    await pressLesson();
    settleShow('failed');
    expect(page).toMatchObject({ navigationShown: 1, panesClosed: 1 });
  });

  it('leaves a page the show never pressed a key on alone', () => {
    settleShow('stopped');
    expect(page).toMatchObject({ navigationShown: 0, panesClosed: 0 });
  });

  it('leaves the page alone when a show ran to its end', async () => {
    await pressLesson();
    settleShow('done');
    expect(page).toMatchObject({ navigationShown: 0, panesClosed: 0 });
  });

  it('keeps a second pane after a finished show and a later stopped run', async () => {
    await pressLesson({ inLesson: true });
    settleShow('done');
    // Another chapter runs, the person opens a second pane and stops it.
    page.layerOpen = true;
    settleShow('stopped');
    expect(page).toMatchObject({
      navigationShown: 0,
      panesClosed: 0,
      escapes: 0,
    });
  });

  it('acts once on a stopped show, not again on the next stopped run', async () => {
    await pressLesson();
    settleShow('stopped');
    settleShow('stopped');
    expect(page).toMatchObject({ navigationShown: 1, panesClosed: 1 });
  });
});
