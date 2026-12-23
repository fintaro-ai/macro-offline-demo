/**
 * The start dialog's guided starts, over the real dialog and radio cards; the
 * shell, the live agent and the reload are stood in.
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { takeResumeNote } from '../agent/runtime/resume';
import { activateWorldPackById } from '../seed/world';
import { StartDialog } from './start-dialog';

const [kitId, setKitId] = createSignal('kira');

const mocks = vi.hoisted(() => ({
  lesson: 'kira-tag' as string | undefined,
  reloads: false,
  runChapter: vi.fn(async () => undefined),
  runTour: vi.fn(async () => undefined),
  applyStartChoice: vi.fn(),
}));

vi.mock('../agent/ui/context', () => ({
  useOfferedLiveAgent: () => ({
    lesson: () => mocks.lesson,
    runChapter: mocks.runChapter,
    runTour: mocks.runTour,
  }),
}));
vi.mock('../studio/engine', () => ({
  useBrandStudio: () => ({ activeKit: () => ({ id: kitId() }) }),
}));
vi.mock('./brand-select', () => ({ BrandSelect: () => null }));
vi.mock('../meeting-live/entry', () => ({ MeetingEntry: () => null }));
vi.mock('./context', () => ({
  useDemoShell: () => ({
    busy: () => false,
    run: (action: () => Promise<unknown>) => action(),
  }),
}));
vi.mock('./actions', () => ({
  demoLocale: () => 'en',
  startNeedsReload: () => mocks.reloads,
  applyStartChoice: mocks.applyStartChoice,
}));

const EXAMPLES = 'See examples and try them';
const WORKSPACE = 'Explore the workspace';

const onStarted = vi.fn();

function open() {
  render(() => (
    <StartDialog open onDismiss={() => undefined} onStarted={onStarted} />
  ));
}

const modes = () =>
  within(screen.getByRole('radiogroup', { name: 'How to start' }));
const picked = () => modes().getByRole('radio', { checked: true });
const start = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Start the demo' }));

beforeEach(() => {
  localStorage.clear();
  activateWorldPackById('kira');
  setKitId('kira');
  mocks.lesson = 'kira-tag';
  mocks.reloads = false;
  mocks.applyStartChoice.mockImplementation(async () => mocks.reloads);
});

afterEach(() => {
  cleanup();
  activateWorldPackById('alpenblick');
  vi.clearAllMocks();
});

describe('the start dialog with a tutorial', () => {
  it('offers the examples first, already picked, and opens them', async () => {
    open();
    expect(modes().getAllByRole('radio')[0]).toBe(
      screen.getByLabelText(EXAMPLES)
    );
    expect(picked()).toBe(screen.getByLabelText(EXAMPLES));

    start();
    await vi.waitFor(() =>
      expect(mocks.runChapter).toHaveBeenCalledExactlyOnceWith('kira-tag', {
        learn: true,
      })
    );
    expect(mocks.applyStartChoice).toHaveBeenCalledWith(
      { locale: 'en', mode: 'signed-in' },
      { brandChanged: false }
    );
    expect(onStarted).toHaveBeenCalledOnce();
    expect(mocks.runTour).not.toHaveBeenCalled();
  });

  it('hands the examples to the next load when the start reloads', async () => {
    mocks.reloads = true;
    open();
    start();
    await vi.waitFor(() =>
      expect(mocks.applyStartChoice).toHaveBeenCalledOnce()
    );
    expect(takeResumeNote()).toEqual({
      kind: 'run',
      chapterId: 'kira-tag',
      learn: true,
    });
    expect(mocks.runChapter).not.toHaveBeenCalled();
  });

  it('takes the examples back once a brand of another world is picked', () => {
    open();
    setKitId('fintaro-workspace');
    expect(screen.queryByLabelText(EXAMPLES)).toBeNull();
    expect(picked()).toBe(screen.getByLabelText(WORKSPACE));
  });
});

describe('the start dialog without a tutorial', () => {
  it('opens on the workspace', () => {
    mocks.lesson = undefined;
    open();
    expect(screen.queryByLabelText(EXAMPLES)).toBeNull();
    expect(picked()).toBe(screen.getByLabelText(WORKSPACE));
  });

  it('still plays the whole tour', async () => {
    mocks.lesson = undefined;
    open();
    fireEvent.click(screen.getByLabelText('Let the live agent guide you'));
    start();
    await vi.waitFor(() => expect(mocks.runTour).toHaveBeenCalledOnce());
    expect(mocks.runChapter).not.toHaveBeenCalled();
  });
});
