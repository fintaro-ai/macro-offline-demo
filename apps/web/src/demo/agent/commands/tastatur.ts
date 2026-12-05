/**
 * What the agent does on request about the keyboard: show the app's most
 * important shortcuts by pressing them (the chapter "Tastenkürzel"), or ask
 * the person to press them ("Du bist dran", `../keys/practice.ts`). Practice
 * needs a hardware keyboard, so it is not offered on a phone or tablet: there
 * a request for it plays the show, which only explains the keys.
 */
import type { AgentCommand, CommandGroup } from '../core/catalogue';
import { call, say, scene } from '../core/script';
import { tourScenes } from '../scripts';

/** What names the topic: the shortcuts, hotkeys, the keyboard. */
const TOPIC = [
  'tastenkuerzel',
  'tastenkombination*',
  'tastenbefehl*',
  'tastaturkuerzel',
  'kuerzel',
  'shortcut*',
  'hotkey*',
  'tastatur',
  'keyboard',
  'keys',
];

/** The wish to try it oneself. */
const PRACTICE = [
  'ueb*',
  'lern*',
  'learn*',
  'practi*',
  'train*',
  'quiz*',
  'abfrag*',
  'du bist dran',
  'your turn',
  'selbst',
  'myself',
];

const SHOW_SHORTCUTS: AgentCommand = {
  id: 'show-shortcuts',
  titleKey: 'demo.agentCommandShowShortcuts',
  exampleKeys: ['demo.agentExampleShortcuts'],
  keywords: [TOPIC],
  hints: ['zeig*', 'show', 'erklaer*', 'explain', 'vorfuehr*'],
  params: [],
  touch: true,
  reply: (_params, context) =>
    context.t(
      context.touch
        ? 'demo.agentReplyShortcutsTouch'
        : 'demo.agentReplyShortcuts'
    ),
  build: (_params, context) => tourScenes(context, 'tastatur'),
};

const PRACTICE_SHORTCUTS: AgentCommand = {
  id: 'practice-shortcuts',
  titleKey: 'demo.agentCommandPracticeShortcuts',
  exampleKeys: ['demo.agentExamplePractice'],
  keywords: [TOPIC, PRACTICE],
  params: [],
  touch: false,
  reply: (_params, context) => context.t('demo.agentReplyPractice'),
  build: (_params, context) => [
    scene('practice', context.t('demo.agentCommandPracticeShortcuts'), [
      say(context.t('demo.agentSayPractice')),
      call(
        async (screen) => {
          // The practice goes on after the run: the bar stays, the person presses.
          // Loaded now, so the catalogue itself needs no DOM.
          const { startPractice } = await import('../keys/practice');
          const started = await startPractice();
          if (started === 'started') return;
          await screen.perform(
            say(
              context.t(
                started === 'touch'
                  ? 'demo.agentReplyPracticeTouch'
                  : 'demo.agentReplyPracticeEmpty'
              )
            )
          );
        },
        { label: 'start the keyboard practice' }
      ),
    ]),
  ],
};

export const KEYBOARD_COMMANDS: CommandGroup = {
  commands: [SHOW_SHORTCUTS, PRACTICE_SHORTCUTS],
};
