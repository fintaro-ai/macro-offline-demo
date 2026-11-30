/**
 * The chapters of the „Demo-Leitfaden“: a business story for companies in
 * Germany and Austria, the screen that shows it, and the controls to point
 * at. Steps point at the targets the app's own view tours register
 * (`features/<view>/tour.ts`), so the guide follows the views as they change.
 */
import { VIEW_SHELL_TOUR } from '@app/components/view-shell/tour';
import { AGENTS_TOUR } from '@app/features/agents-view/tour';
import { CALENDAR_TOUR } from '@app/features/calendar-view/tour';
import { CHANNEL_TOUR } from '@app/features/channel/tour';
import { CHANNELS_TOUR } from '@app/features/channels-view/tour';
import { APP_TOUR } from '@app/features/command/sidebar/tour';
import { COMPANIES_TOUR } from '@app/features/crm/tour';
import { EMAIL_TOUR } from '@app/features/email-view/tour';
import { HOME_TOUR } from '@app/features/home/tour';
import { TASKS_TOUR } from '@app/features/tasks-view/tour';
import type { TranslationKey } from '@app/lib/i18n';
import type { Placement } from '@floating-ui/dom';
import type { TourTarget } from '@ui/components/Tour';

type Targets = TourTarget | readonly TourTarget[];

export type GuideStepDefinition = {
  /** Where the step points, first shown wins; omit to float the card. */
  target?: Targets;
  /** A control that reveals the target, marked while the target is missing. */
  entry?: Targets;
  entryKey?: TranslationKey;
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
  placement?: Placement;
};

/** Something a chapter offers beside „Zeigen“. */
export type GuideChapterAction = 'start-onboarding' | 'show-flags';

/**
 * An item a chapter opens when the demo world has it (the #vertrieb channel,
 * the Donautal offer); the chapter's view otherwise.
 */
export type GuideFocus = {
  kind: 'channel' | 'document' | 'email' | 'company';
  /** Matches the item's name in either language. */
  name: RegExp;
};

export type GuideChapter = {
  id: string;
  route: string;
  titleKey: TranslationKey;
  summaryKey: TranslationKey;
  storyKey: TranslationKey;
  focus?: GuideFocus;
  action?: { kind: GuideChapterAction; labelKey: TranslationKey };
  steps: readonly GuideStepDefinition[];
};

const SIDEBAR = VIEW_SHELL_TOUR.sidebarToggle;

export const GUIDE_CHAPTERS: readonly GuideChapter[] = [
  {
    id: 'home',
    route: '/home',
    titleKey: 'demo.guide1Title',
    summaryKey: 'demo.guide1Summary',
    storyKey: 'demo.guide1Story',
    steps: [
      {
        target: [HOME_TOUR.list, VIEW_SHELL_TOUR.aside],
        entry: SIDEBAR,
        entryKey: 'demo.guideShowSidebar',
        titleKey: 'demo.guide1Step1Title',
        bodyKey: 'demo.guide1Step1Body',
      },
      {
        target: VIEW_SHELL_TOUR.main,
        titleKey: 'demo.guide1Step2Title',
        bodyKey: 'demo.guide1Step2Body',
        placement: 'left-start',
      },
    ],
  },
  {
    id: 'channels',
    route: '/channels',
    titleKey: 'demo.guide2Title',
    summaryKey: 'demo.guide2Summary',
    storyKey: 'demo.guide2Story',
    focus: { kind: 'channel', name: /^#?vertrieb$|^#?sales$/i },
    steps: [
      {
        target: [CHANNELS_TOUR.list, VIEW_SHELL_TOUR.aside],
        entry: SIDEBAR,
        entryKey: 'demo.guideShowSidebar',
        titleKey: 'demo.guide2Step1Title',
        bodyKey: 'demo.guide2Step1Body',
      },
      {
        target: CHANNEL_TOUR.messages,
        entry: [CHANNELS_TOUR.conversation, SIDEBAR],
        entryKey: 'demo.guide2Step2Entry',
        titleKey: 'demo.guide2Step2Title',
        bodyKey: 'demo.guide2Step2Body',
        placement: 'left-start',
      },
      {
        target: CHANNEL_TOUR.composer,
        entry: [CHANNELS_TOUR.conversation, SIDEBAR],
        entryKey: 'demo.guide2Step2Entry',
        titleKey: 'demo.guide2Step3Title',
        bodyKey: 'demo.guide2Step3Body',
        placement: 'top-start',
      },
    ],
  },
  {
    id: 'mail',
    route: '/mail',
    titleKey: 'demo.guide3Title',
    summaryKey: 'demo.guide3Summary',
    storyKey: 'demo.guide3Story',
    steps: [
      {
        target: [EMAIL_TOUR.signalNoise, EMAIL_TOUR.list],
        entry: [EMAIL_TOUR.inbox, SIDEBAR],
        entryKey: 'demo.guide3Step1Entry',
        titleKey: 'demo.guide3Step1Title',
        bodyKey: 'demo.guide3Step1Body',
      },
      {
        target: [EMAIL_TOUR.list, EMAIL_TOUR.search, VIEW_SHELL_TOUR.main],
        titleKey: 'demo.guide3Step2Title',
        bodyKey: 'demo.guide3Step2Body',
      },
    ],
  },
  {
    id: 'documents',
    route: '/documents',
    titleKey: 'demo.guide4Title',
    summaryKey: 'demo.guide4Summary',
    storyKey: 'demo.guide4Story',
    focus: { kind: 'document', name: /donautal/i },
    steps: [
      {
        target: [VIEW_SHELL_TOUR.aside, VIEW_SHELL_TOUR.main],
        entry: SIDEBAR,
        entryKey: 'demo.guideShowSidebar',
        titleKey: 'demo.guide4Step1Title',
        bodyKey: 'demo.guide4Step1Body',
      },
      {
        target: VIEW_SHELL_TOUR.main,
        titleKey: 'demo.guide4Step2Title',
        bodyKey: 'demo.guide4Step2Body',
        placement: 'left-start',
      },
    ],
  },
  {
    id: 'tasks',
    route: '/tasks',
    titleKey: 'demo.guide5Title',
    summaryKey: 'demo.guide5Summary',
    storyKey: 'demo.guide5Story',
    steps: [
      {
        target: [VIEW_SHELL_TOUR.aside, VIEW_SHELL_TOUR.main],
        entry: SIDEBAR,
        entryKey: 'demo.guideShowSidebar',
        titleKey: 'demo.guide5Step1Title',
        bodyKey: 'demo.guide5Step1Body',
      },
      {
        target: VIEW_SHELL_TOUR.main,
        titleKey: 'demo.guide5Step2Title',
        bodyKey: 'demo.guide5Step2Body',
        placement: 'left-start',
      },
      {
        target: [TASKS_TOUR.filter, VIEW_SHELL_TOUR.topBar],
        titleKey: 'demo.guide5Step3Title',
        bodyKey: 'demo.guide5Step3Body',
        placement: 'bottom-end',
      },
    ],
  },
  {
    id: 'crm',
    route: '/companies',
    titleKey: 'demo.guide6Title',
    summaryKey: 'demo.guide6Summary',
    storyKey: 'demo.guide6Story',
    steps: [
      {
        target: [COMPANIES_TOUR.records, VIEW_SHELL_TOUR.main],
        entry: SIDEBAR,
        entryKey: 'demo.guideShowSidebar',
        titleKey: 'demo.guide6Step1Title',
        bodyKey: 'demo.guide6Step1Body',
      },
      {
        target: VIEW_SHELL_TOUR.main,
        titleKey: 'demo.guide6Step2Title',
        bodyKey: 'demo.guide6Step2Body',
        placement: 'left-start',
      },
    ],
  },
  {
    id: 'calendar',
    route: '/calendar/week',
    titleKey: 'demo.guide7Title',
    summaryKey: 'demo.guide7Summary',
    storyKey: 'demo.guide7Story',
    steps: [
      {
        target: [CALENDAR_TOUR.grid, VIEW_SHELL_TOUR.main],
        titleKey: 'demo.guide7Step1Title',
        bodyKey: 'demo.guide7Step1Body',
        placement: 'left-start',
      },
      {
        target: [CALENDAR_TOUR.availability, CALENDAR_TOUR.upcoming],
        entry: [CALENDAR_TOUR.sidebarToggle, SIDEBAR],
        entryKey: 'demo.guide7Step2Entry',
        titleKey: 'demo.guide7Step2Title',
        bodyKey: 'demo.guide7Step2Body',
      },
    ],
  },
  {
    id: 'agents',
    route: '/agents',
    titleKey: 'demo.guide8Title',
    summaryKey: 'demo.guide8Summary',
    storyKey: 'demo.guide8Story',
    steps: [
      {
        target: [AGENTS_TOUR.modeSwitch, AGENTS_TOUR.composer],
        entry: APP_TOUR.createMenu,
        titleKey: 'demo.guide8Step1Title',
        bodyKey: 'demo.guide8Step1Body',
      },
      {
        target: [AGENTS_TOUR.agentList, VIEW_SHELL_TOUR.aside],
        entry: [AGENTS_TOUR.rosterNav, SIDEBAR],
        entryKey: 'demo.guide8Step2Entry',
        titleKey: 'demo.guide8Step2Title',
        bodyKey: 'demo.guide8Step2Body',
      },
    ],
  },
  {
    id: 'routines',
    route: '/routines',
    titleKey: 'demo.guide9Title',
    summaryKey: 'demo.guide9Summary',
    storyKey: 'demo.guide9Story',
    steps: [
      {
        target: VIEW_SHELL_TOUR.main,
        titleKey: 'demo.guide9Step1Title',
        bodyKey: 'demo.guide9Step1Body',
        placement: 'left-start',
      },
    ],
  },
  {
    id: 'teams',
    route: '/settings/team-members',
    titleKey: 'demo.guide10Title',
    summaryKey: 'demo.guide10Summary',
    storyKey: 'demo.guide10Story',
    steps: [
      {
        titleKey: 'demo.guide10Step1Title',
        bodyKey: 'demo.guide10Step1Body',
      },
    ],
  },
  {
    id: 'onboarding',
    route: '/settings/team-members',
    titleKey: 'demo.guide11Title',
    summaryKey: 'demo.guide11Summary',
    storyKey: 'demo.guide11Story',
    action: { kind: 'start-onboarding', labelKey: 'demo.guide11Action' },
    steps: [
      {
        titleKey: 'demo.guide11Step1Title',
        bodyKey: 'demo.guide11Step1Body',
      },
    ],
  },
  {
    id: 'experimental',
    route: '/for-you',
    titleKey: 'demo.guide12Title',
    summaryKey: 'demo.guide12Summary',
    storyKey: 'demo.guide12Story',
    action: { kind: 'show-flags', labelKey: 'demo.guide12Action' },
    steps: [
      {
        target: VIEW_SHELL_TOUR.main,
        titleKey: 'demo.guide12Step1Title',
        bodyKey: 'demo.guide12Step1Body',
        placement: 'left-start',
      },
    ],
  },
];

export function guideChapter(id: string): GuideChapter | undefined {
  return GUIDE_CHAPTERS.find((chapter) => chapter.id === id);
}
