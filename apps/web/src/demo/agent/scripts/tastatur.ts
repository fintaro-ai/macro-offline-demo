/**
 * Chapter "Tastenkürzel": the agent shows the most important shortcuts of the
 * real app, one after the other, with real key events. Each shortcut is shown
 * large in the app's hotkey style, said in a sentence, pressed, and its
 * result stays on screen before the next one. The shortcuts are those of
 * `../keys/shortcuts.ts`, checked against the app's registry as the show
 * runs. A phone has no keyboard: there the keys are shown and explained, and
 * nothing is pressed.
 */
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
  type ScriptContext,
  say,
  scene,
} from '../core/script';
import { recap } from '../fx/steps';
import {
  findLesson,
  type KeyLesson,
  type LessonGroup,
  lessonsOf,
} from '../keys/shortcuts';
import {
  lessonSteps,
  NAVIGATION_SHOWN,
  resetShownLessons,
} from '../keys/steps';
import { openArea } from './areas';

/** The order a person is shown the go-to shortcuts in: away from home, and back. */
const NAVIGATE_ORDER = [
  'go-tasks',
  'go-mail',
  'go-calendar',
  'go-channels',
  'go-files',
  'go-home',
];

function ordered(group: LessonGroup): KeyLesson[] {
  const lessons = lessonsOf(group);
  if (group !== 'navigate') return lessons;
  return NAVIGATE_ORDER.map(findLesson).filter(
    (lesson): lesson is KeyLesson => lesson !== undefined
  );
}

/** The scene of one group: from the home view, each shortcut in turn. */
function groupScene(
  context: ScriptContext,
  group: LessonGroup,
  title: string,
  intro: string
): AgentScene {
  const steps: AgentStep[] = [];
  for (const lesson of ordered(group)) {
    steps.push(
      ...lessonSteps(
        context,
        lesson,
        // The second pane closes from where the new pane left the focus.
        lesson.id === 'close-pane' ? { prepare: false } : {}
      )
    );
    // The shortcut that hides the navigation is shown a second time to bring it back.
    if (lesson.id === 'toggle-navigation') {
      steps.push(
        ...lessonSteps(context, lesson, {
          showKey: 'demo.keysShowToggleNavigationBack',
          outcome: NAVIGATION_SHOWN,
          prepare: false,
        })
      );
    }
  }

  return scene(`keys-${group}`, title, [
    ...(group === 'find' ? [resetShownLessons()] : []),
    // Home through the rail, not the address: the cursor shows the way.
    ...(context.touch ? [] : openArea(context, 'home')),
    say(intro),
    ...steps,
  ]);
}

function build(context: ScriptContext): AgentScene[] {
  const { t } = context;
  const count = new Set(
    (['find', 'navigate', 'view'] as const).flatMap((group) =>
      ordered(group).map((lesson) => lesson.id)
    )
  ).size;

  const scenes = [
    groupScene(
      context,
      'find',
      t('demo.agentKeysSceneFind'),
      t(context.touch ? 'demo.agentKeysIntroTouch' : 'demo.agentKeysIntro')
    ),
    groupScene(
      context,
      'navigate',
      t('demo.agentKeysSceneNavigate'),
      t('demo.agentKeysNavigate')
    ),
    groupScene(
      context,
      'view',
      t('demo.agentKeysSceneView'),
      t('demo.agentKeysView')
    ),
  ];
  const last = scenes[scenes.length - 1];
  if (last) {
    last.steps.push(
      recap(t('demo.agentKeysRecap', { count })),
      say(t(context.touch ? 'demo.agentKeysDoneTouch' : 'demo.agentKeysDone'))
    );
  }
  return scenes;
}

export const KEYBOARD_CHAPTER: AgentChapter = {
  id: 'tastatur',
  titleKey: 'demo.agentChapterKeysTitle',
  summaryKey: 'demo.agentChapterKeysSummary',
  touch: true,
  names: [
    'tastatur',
    'tastenkuerzel',
    'tastenkombination*',
    'shortcut*',
    'hotkey*',
    'keyboard',
    'keys',
  ],
  build,
};
