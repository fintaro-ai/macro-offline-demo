import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  currentLesson,
  endPractice,
  forgetProgress,
  handlePracticeKey,
  practiceState,
  skipLesson,
  startPractice,
} from './practice';

/** What the practice did to the app: keys pressed, scope left, routes tidied to. */
const app = vi.hoisted(() => ({
  scope: 'global',
  pressed: [] as string[],
  cleared: 0,
  exited: 0,
  routes: [] as string[],
}));

vi.mock('@core/mobile/isTouchDevice', () => ({ isTouchDevice: () => false }));
vi.mock('@app/constants/hotkeys', () => ({
  GO_TO_COMMAND_SCOPE: 'command-scope-go-to',
}));
vi.mock('@core/hotkey/state', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@core/hotkey/state')>()),
  activeScope: () => app.scope,
  clearPressedKeys: () => {
    app.cleared += 1;
  },
}));
vi.mock('@core/hotkey/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@core/hotkey/utils')>()),
  activateClosestDOMScope: () => {
    app.exited += 1;
    app.scope = 'global';
  },
}));
vi.mock('./press', () => ({
  isMacPlatform: () => false,
  pressHotkey: (hotkey: string) => {
    app.pressed.push(hotkey);
  },
}));
vi.mock('./registry', async () => {
  const { KEY_LESSONS } = await import('./shortcuts');
  return {
    REGISTRY_LOOKUP: (token: string) =>
      KEY_LESSONS.flatMap((lesson) =>
        lesson.keys.filter((_, index) => lesson.tokens[index] === token)
      ),
  };
});
vi.mock('./screen', () => ({
  isOwnUi: (element: Element | null | undefined) =>
    Boolean(element?.closest('[data-demo-keyboard-practice]')),
  tidyScreen: async (route = '/home') => {
    app.routes.push(route);
  },
}));

const GO_TO = 'command-scope-go-to';

let clock = 0;

type Press = { held: boolean };

/** One trusted key press, as a person's keyboard sends it. */
function press(
  key: string,
  init: Partial<
    Pick<KeyboardEvent, 'code' | 'shiftKey' | 'ctrlKey' | 'altKey' | 'metaKey'>
  > = {},
  target: EventTarget = document.body
): Press {
  clock += 100;
  const result = { held: false };
  const event = {
    key,
    code: '',
    shiftKey: false,
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    ...init,
    repeat: false,
    isTrusted: true,
    target,
    timeStamp: clock,
    preventDefault: () => undefined,
    stopImmediatePropagation: () => {
      result.held = true;
    },
  };
  handlePracticeKey(event as unknown as KeyboardEvent);
  return result;
}

/** Starts a practice over every lesson and skips to `id`. */
async function askFor(id: string): Promise<void> {
  expect(await startPractice({ all: true })).toBe('started');
  while (currentLesson()?.id !== id) {
    const before = currentLesson()?.id;
    skipLesson();
    await vi.waitFor(() => {
      expect(currentLesson()?.id).not.toBe(before);
      expect(practiceState.settling).toBe(false);
    });
  }
}

function phase(): string | undefined {
  return practiceState.session?.phase;
}

function wrongPresses(): number {
  const session = practiceState.session;
  return session?.items[session.index]?.wrong ?? 0;
}

beforeEach(() => {
  app.scope = 'global';
  app.pressed = [];
  app.cleared = 0;
  app.exited = 0;
  app.routes = [];
  forgetProgress();
});

afterEach(async () => {
  await endPractice();
  document.body.innerHTML = '';
});

describe('the practice on a German keyboard', () => {
  it('takes Shift+7 for the search and gives the app the slash', async () => {
    await askFor('search');
    const slash = press('/', { code: 'Digit7', shiftKey: true });
    expect(phase()).toBe('answered');
    // Held back from the app, which would read "shift+/" (the shortcut list).
    expect(slash.held).toBe(true);
    expect(app.pressed).toEqual(['/']);
  });

  it('takes Control+Shift+comma for the settings', async () => {
    await askFor('settings');
    const settings = press(';', {
      code: 'Comma',
      shiftKey: true,
      ctrlKey: true,
    });
    expect(phase()).toBe('answered');
    expect(settings.held).toBe(true);
    expect(app.pressed).toEqual(['cmd+;']);
  });

  it('still calls a US question mark wrong when the search is asked for', async () => {
    await askFor('search');
    const question = press('?', { code: 'Slash', shiftKey: true });
    expect(phase()).toBe('asking');
    expect(question.held).toBe(true);
    expect(wrongPresses()).toBe(1);
    expect(app.pressed).toEqual([]);
  });

  it('names a German slash as the slash when it is wrong', async () => {
    await askFor('command-menu');
    press('/', { code: 'Digit7', shiftKey: true });
    expect(practiceState.session?.lastWrong).toBe('/');
    expect(app.pressed).toEqual([]);
  });

  it('calls Shift+7 wrong when the shortcut list is asked for', async () => {
    // The app opens the list only for a real "?", not for a shifted slash.
    await askFor('shortcuts');
    const slash = press('/', { code: 'Digit7', shiftKey: true });
    expect(phase()).toBe('asking');
    expect(slash.held).toBe(true);
    expect(practiceState.session?.lastWrong).toBe('/');
    expect(app.pressed).toEqual([]);
  });

  it('lets the shortcut list through as typed (Shift+ß is "?")', async () => {
    await askFor('shortcuts');
    const question = press('?', { code: 'Minus', shiftKey: true });
    expect(phase()).toBe('answered');
    expect(question.held).toBe(false);
    expect(app.pressed).toEqual([]);
  });
});

describe('a two-key shortcut in the practice', () => {
  it('takes the app out of its "go to" scope after a wrong second key', async () => {
    await askFor('go-tasks');
    expect(press('g').held).toBe(false);
    app.scope = GO_TO;
    expect(press('x').held).toBe(true);
    expect(app.exited).toBe(1);
    expect(app.cleared).toBe(1);
    expect(app.scope).toBe('global');

    // A quick new try reaches the app as a new sequence.
    expect(press('g').held).toBe(false);
    app.scope = GO_TO;
    expect(press('t').held).toBe(false);
    expect(phase()).toBe('answered');
  });

  it('starts over at a second "g", in the app too', async () => {
    await askFor('go-tasks');
    press('g');
    app.scope = GO_TO;
    const again = press('g');
    // The app sees it as a new leader, not as "g g" in its "go to" scope.
    expect(again.held).toBe(false);
    expect(app.exited).toBe(1);
    expect(practiceState.matched).toBe(1);
    app.scope = GO_TO;
    press('t');
    expect(phase()).toBe('answered');
    expect(wrongPresses()).toBe(0);
  });

  it('starts "go home" away from the home view, so its result shows', async () => {
    await askFor('go-home');
    expect(app.routes.at(-1)).toBe('/tasks');
  });
});

describe('keys that are no answer', () => {
  it('lets Escape through without counting it', async () => {
    await askFor('go-tasks');
    press('g');
    const escapePress = press('Escape');
    expect(escapePress.held).toBe(false);
    expect(wrongPresses()).toBe(0);
    expect(practiceState.matched).toBe(0);
    expect(phase()).toBe('asking');
  });

  it('leaves typing in the demo UI alone', async () => {
    await askFor('command-menu');
    const bar = document.createElement('div');
    bar.setAttribute('data-demo-keyboard-practice', '');
    const field = document.createElement('input');
    bar.append(field);
    document.body.append(bar);
    expect(press('k', {}, field).held).toBe(false);
    expect(press('j', {}, field).held).toBe(false);
    expect(wrongPresses()).toBe(0);
  });

  it('gives the keyboard back once the summary shows', async () => {
    expect(await startPractice({ all: true })).toBe('started');
    while (phase() !== 'finished') {
      const before = currentLesson()?.id;
      skipLesson();
      await vi.waitFor(() => {
        expect(phase() === 'finished' || currentLesson()?.id !== before).toBe(
          true
        );
        expect(practiceState.settling).toBe(false);
      });
    }
    expect(practiceState.summary).toBeDefined();
    expect(practiceState.active).toBe(true);
    expect(press('k').held).toBe(false);
    expect(press('k', { ctrlKey: true }).held).toBe(false);
  });
});
