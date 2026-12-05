/**
 * The shortcuts the keyboard chapter shows and practises. Every entry names
 * the registry token of the real Macro shortcut (`@core/hotkey/tokens`) and
 * the key the registry holds for it, in the registry's own spelling
 * (`cmd+k`, `g` then `h`). Nothing here is invented: at run time
 * `lessonAvailable` reads the live registry and a lesson whose key is not
 * registered there is left out (`resolveLessons`). Pure: no DOM, no storage.
 */
import type { TranslationKey } from '@app/lib/i18n';
import { type HotkeyToken, TOKENS } from '@core/hotkey/tokens';

/** The three scenes of the chapter, and the sections of the practice summary. */
export type LessonGroup = 'find' | 'navigate' | 'view';

export type KeyLesson = {
  id: string;
  group: LessonGroup;
  /** One registry hotkey per press, in order: `['g', 'h']` is "g, then h". */
  keys: readonly string[];
  /** The registry token of each press, same order as `keys`. */
  tokens: readonly HotkeyToken[];
  /** False keeps it out of "Du bist dran" (the layout cannot type it, or it needs the show before it). */
  practice: boolean;
  /** What the person is asked to do, "Open the command bar". */
  promptKey: TranslationKey;
  /** What the agent says while it shows it, and what the person has just done. */
  showKey: TranslationKey;
};

const GO_TO = TOKENS.sidebar.goToLeader;

function goTo(
  id: string,
  letter: string,
  token: HotkeyToken,
  promptKey: TranslationKey,
  showKey: TranslationKey
): KeyLesson {
  return {
    id,
    group: 'navigate',
    keys: ['g', letter],
    tokens: [GO_TO, token],
    practice: true,
    promptKey,
    showKey,
  };
}

export const KEY_LESSONS: readonly KeyLesson[] = [
  {
    id: 'command-menu',
    group: 'find',
    keys: ['cmd+k'],
    tokens: [TOKENS.global.commandMenu],
    practice: true,
    promptKey: 'demo.keysPromptCommandMenu',
    showKey: 'demo.keysShowCommandMenu',
  },
  {
    id: 'search',
    group: 'find',
    keys: ['/'],
    tokens: [TOKENS.sidebar.goTo.search],
    practice: true,
    promptKey: 'demo.keysPromptSearch',
    showKey: 'demo.keysShowSearch',
  },
  {
    id: 'create',
    group: 'find',
    keys: ['c'],
    tokens: [TOKENS.global.createCommand],
    practice: true,
    promptKey: 'demo.keysPromptCreate',
    showKey: 'demo.keysShowCreate',
  },
  goTo(
    'go-home',
    'h',
    TOKENS.sidebar.goTo.home,
    'demo.keysPromptGoHome',
    'demo.keysShowGoHome'
  ),
  goTo(
    'go-tasks',
    't',
    TOKENS.sidebar.goTo.tasks,
    'demo.keysPromptGoTasks',
    'demo.keysShowGoTasks'
  ),
  goTo(
    'go-mail',
    'e',
    TOKENS.sidebar.goTo.mail,
    'demo.keysPromptGoMail',
    'demo.keysShowGoMail'
  ),
  goTo(
    'go-calendar',
    'r',
    TOKENS.sidebar.goTo.calendar,
    'demo.keysPromptGoCalendar',
    'demo.keysShowGoCalendar'
  ),
  goTo(
    'go-channels',
    'c',
    TOKENS.sidebar.goTo.channels,
    'demo.keysPromptGoChannels',
    'demo.keysShowGoChannels'
  ),
  goTo(
    'go-files',
    'f',
    TOKENS.sidebar.goTo.documents,
    'demo.keysPromptGoFiles',
    'demo.keysShowGoFiles'
  ),
  {
    id: 'toggle-navigation',
    group: 'view',
    keys: ['cmd+.'],
    tokens: [TOKENS.workspace.toggleNavigation],
    practice: true,
    promptKey: 'demo.keysPromptToggleNavigation',
    showKey: 'demo.keysShowToggleNavigation',
  },
  {
    id: 'shortcuts',
    group: 'view',
    keys: ['shift+/'],
    tokens: [TOKENS.global.keyboardShortcuts],
    practice: true,
    promptKey: 'demo.keysPromptShortcuts',
    showKey: 'demo.keysShowShortcuts',
  },
  {
    id: 'settings',
    group: 'view',
    keys: ['cmd+;'],
    tokens: [TOKENS.global.toggleSettings],
    practice: true,
    promptKey: 'demo.keysPromptSettings',
    showKey: 'demo.keysShowSettings',
  },
  {
    // Typing a backslash needs AltGr on many layouts: shown, not asked for.
    id: 'new-pane',
    group: 'view',
    keys: ['\\'],
    tokens: [TOKENS.global.createNewSplit],
    practice: false,
    promptKey: 'demo.keysPromptNewPane',
    showKey: 'demo.keysShowNewPane',
  },
  {
    // The browser's tabs close with the browser; the app's own panes close
    // with this key (desktop tabs exist only in the macOS app).
    id: 'close-pane',
    group: 'view',
    keys: ['cmd+escape'],
    tokens: [TOKENS.split.close],
    practice: false,
    promptKey: 'demo.keysPromptClosePane',
    showKey: 'demo.keysShowClosePane',
  },
];

export function findLesson(id: string): KeyLesson | undefined {
  return KEY_LESSONS.find((lesson) => lesson.id === id);
}

/** The lessons of one scene, in order. */
export function lessonsOf(group: LessonGroup): KeyLesson[] {
  return KEY_LESSONS.filter((lesson) => lesson.group === group);
}

/** The lessons "Du bist dran" asks for. */
export function practiceLessons(): KeyLesson[] {
  return KEY_LESSONS.filter((lesson) => lesson.practice);
}

/** The keys of every command the registry holds for a token, from any scope. */
export type RegistryLookup = (token: HotkeyToken) => readonly string[];

/**
 * Whether the registry still holds each of the lesson's keys under its token.
 * A key or token the app dropped or moved turns the lesson off instead of
 * teaching a shortcut that does nothing.
 */
export function lessonAvailable(
  lesson: KeyLesson,
  lookup: RegistryLookup
): boolean {
  return lesson.keys.every((key, index) => {
    const token = lesson.tokens[index];
    return token !== undefined && lookup(token).includes(key);
  });
}

/** The lessons whose keys the registry holds right now. */
export function resolveLessons(
  lessons: readonly KeyLesson[],
  lookup: RegistryLookup
): KeyLesson[] {
  return lessons.filter((lesson) => lessonAvailable(lesson, lookup));
}
