/**
 * Chapter "Durchtippen": one calm pass through the app, area by area, in
 * which the agent types one thing into each: a task, a paragraph of a
 * document, a message in a channel, a reply to a customer, an event with a
 * guest and a note at the customer. Each area is opened once from the
 * sidebar, with one caption, a short pause, typing at the calm pace, a
 * pause, and the result pulsed. No address jumps between the scenes.
 *
 * It is played on request, not in the whole tour, which shows these areas
 * in their own chapters. A replay shows what an earlier run typed instead
 * of typing it twice; resetting the demo brings the typing back.
 */
import type { TranslationKey } from '@app/lib/i18n';
import { findDemoPerson } from '../../seed/world';
import { demoShows } from '../../settings/access';
import { findDate } from '../core/dates';
import {
  type AgentChapter,
  type AgentScene,
  type AgentStep,
  calmly,
  click,
  moveTo,
  pause,
  type ScriptContext,
  say,
  scene,
  waitFor,
} from '../core/script';
import { byRole, byText, type TargetSpec } from '../core/target';
import { highlight, recap } from '../fx/steps';
import { openArea } from './areas';
import {
  createEventSteps,
  type EventDraft,
  eventInGrid,
  nextWeekDay,
  showEventSteps,
} from './calendar-steps';
import { channelSays, findSalesChannel } from './kanaele';
import { openChannelSteps, postMessageSteps } from './channel-steps';
import { noteSent, noteSteps, openCompanySteps } from './crm';
import {
  appendLineSteps,
  documentNamed,
  driveRow,
  EDITOR,
  openDriveSteps,
} from './dokument-steps';
import { documentSays } from './dokumente';
import { replyParagraphs } from './e-mail';
import { companyContact, eventExists } from './kalender';
import {
  findCompanyByKey,
  findCompanyThread,
  openThreadSteps,
  replySteps,
  threadAnswered,
} from './mail-steps';
import { onlyWhen, replayOf } from './replay';
import { createTaskSteps, findTaskSteps } from './task-steps';

/** The customer the pass follows through every area. */
const CUSTOMER = 'donautal';
const COMPANY = 'Donautal Logistik AG';
const ASSIGNEE_EMAIL = 'jonas.berger@alpenblick.example';
const THURSDAY = 4;

/** The pause after the caption, before the first key. */
export const BEFORE_TYPING_MS = 1200;
/** The pause after the last key, before the result is shown. */
export const AFTER_TYPING_MS = 1000;

/** One area of the pass: the part that hides it, and its scene. */
type Stop = { part: string; scene: AgentScene };

/**
 * The steps of one area after it is open: look whether an earlier run left
 * the item; if not, caption, pause, calm typing, pause and the result
 * pulsed; if so, point at it and say so.
 */
function typedOnce(
  context: ScriptContext,
  options: {
    exists: Parameters<typeof replayOf>[0];
    caption: string;
    typing: AgentStep[];
    /** Checks and points at the result once it is typed. */
    show?: AgentStep[];
    result: TargetSpec;
    recap: string;
    /** The item's name in the "from an earlier run" recap. */
    item: string;
  }
): AgentStep[] {
  const replay = replayOf(options.exists);
  const shown = options.show ?? [];
  return [
    replay.look,
    ...replay.first([
      say(options.caption),
      pause(BEFORE_TYPING_MS),
      ...calmly(options.typing),
      pause(AFTER_TYPING_MS),
      ...shown,
      highlight(options.result),
      recap(options.recap),
    ]),
    ...replay.again([
      ...shown,
      moveTo(options.result, {
        label: 'point at what an earlier run typed',
        onFail: 'skip',
      }),
      say(context.t('demo.agentTypingAgain')),
      highlight(options.result),
      recap(context.t('demo.agentReplayRecap', { item: options.item })),
    ]),
  ];
}

function taskStop(context: ScriptContext): Stop {
  const { t } = context;
  const title = context.text({
    de: 'Lieferplan mit Donautal abstimmen',
    en: 'Agree the delivery plan with Donautal',
  });
  const assignee = findDemoPerson(ASSIGNEE_EMAIL);
  const due = findDate('friday', context.now())?.date;
  const row = byText(title, { within: byRole('grid'), contains: true });

  return {
    part: 'tasks',
    scene: scene('task', t('demo.agentTypingSceneTask'), [
      ...openArea(context, 'tasks'),
      waitFor({ target: byRole('grid'), idle: true, label: 'the task list' }),
      ...typedOnce(context, {
        exists: (screen) => Boolean(screen.find(row)),
        caption: t('demo.agentTypingTask'),
        // Urgent tasks lead the list, where the new one is easy to find.
        typing: createTaskSteps(context, {
          title,
          urgent: true,
          assignee,
          due,
        }),
        show: findTaskSteps(title),
        result: row,
        recap: t('demo.agentTypingRecapTask', { name: assignee?.name ?? '' }),
        item: title,
      }),
    ]),
  };
}

function documentStop(context: ScriptContext): Stop | undefined {
  const { t } = context;
  const folder = context.text({
    de: 'Notizen & Entwürfe',
    en: 'Notes & drafts',
  });
  const name = context.text({
    de: 'Ideen-Backlog 2027',
    en: 'Ideas backlog 2027',
  });
  const paragraph = context.text({
    de: 'Idee: Neue Funktionen zeigen wir Kunden künftig in kurzen Live-Demos.',
    en: 'Idea: from now on we show customers new features in short live demos.',
  });
  const document = documentNamed(context, name);
  if (!document) return undefined;

  const opened = new RegExp(`/md/${document.id}`);
  const away = (screen: { route: () => string }) =>
    !opened.test(screen.route());

  return {
    part: 'drive',
    scene: scene('document', t('demo.agentTypingSceneDocument'), [
      ...onlyWhen(
        [
          ...openDriveSteps(context),
          click(driveRow(context, folder), {
            label: `open the folder ${folder}`,
          }),
          waitFor({ route: /^\/drive\/folder\//, idle: true }),
          click(driveRow(context, name), { label: `open ${name}` }),
        ],
        away
      ),
      waitFor({ route: opened, idle: true }),
      waitFor({ target: EDITOR }),
      // The document's text arrives after its editor.
      waitFor({ idle: true }),
      ...typedOnce(context, {
        exists: (screen) => documentSays(screen, paragraph),
        caption: t('demo.agentTypingDocument'),
        typing: appendLineSteps(paragraph),
        result: byText(paragraph, { within: EDITOR, contains: true }),
        recap: t('demo.agentTypingRecapDocument', { name }),
        item: name,
      }),
    ]),
  };
}

function channelStop(context: ScriptContext): Stop | undefined {
  const { t } = context;
  const channel = findSalesChannel(context);
  if (!channel) return undefined;
  const message = context.text({
    de: 'Kurzes Update: Donautal bekommt das angepasste Angebot bis Freitag.',
    en: 'Quick update: Donautal gets the revised proposal by Friday.',
  });

  return {
    part: 'channels',
    scene: scene('channel', t('demo.agentTypingSceneChannel'), [
      ...openChannelSteps(context, channel),
      ...typedOnce(context, {
        exists: (screen) => channelSays(screen, channel, message),
        caption: t('demo.agentTypingChannel', { channel: channel.name }),
        typing: postMessageSteps(message),
        result: byText(message, { contains: true }),
        recap: t('demo.agentTypingRecapChannel', { channel: channel.name }),
        item: `#${channel.name}`,
      }),
    ]),
  };
}

function mailStop(context: ScriptContext): Stop | undefined {
  const { t } = context;
  const company = findCompanyByKey(context, CUSTOMER);
  const thread = company && findCompanyThread(context, company.id);
  if (!thread) return undefined;
  const answer = context.text({
    de: 'gerne bestätige ich Ihnen den Liefertermin. Die Unterlagen folgen morgen.',
    en: 'I am happy to confirm the delivery date. The documents follow tomorrow.',
  });

  return {
    part: 'mail',
    scene: scene('mail', t('demo.agentTypingSceneMail'), [
      ...openArea(context, 'mail'),
      ...openThreadSteps(context, thread),
      ...typedOnce(context, {
        exists: (screen) => threadAnswered(screen, thread.id, answer),
        caption: t('demo.agentTypingMail', { name: thread.sender }),
        typing: replySteps(
          context,
          replyParagraphs(context, thread.sender, answer)
        ),
        result: byText(answer, { contains: true }),
        recap: t('demo.agentTypingRecapMail', { name: thread.sender }),
        item: thread.subject,
      }),
    ]),
  };
}

function calendarStop(context: ScriptContext): Stop | undefined {
  const { t } = context;
  const company = findCompanyByKey(context, CUSTOMER);
  const contact = company && companyContact(context, company);
  if (!contact) return undefined;
  const draft: EventDraft = {
    title: context.text({
      de: 'Lieferplanung mit Donautal',
      en: 'Delivery planning with Donautal',
    }),
    day: nextWeekDay(context.now(), THURSDAY),
    start: '14:00',
    end: '15:00',
    guest: contact.email,
  };

  return {
    part: 'calendar',
    scene: scene('calendar', t('demo.agentTypingSceneCalendar'), [
      ...openArea(context, 'calendar'),
      waitFor({ idle: true, label: 'the calendar loads' }),
      ...typedOnce(context, {
        exists: (screen) => eventExists(screen, draft),
        caption: t('demo.agentTypingCalendar', { name: contact.name }),
        typing: createEventSteps(context, draft),
        show: showEventSteps(context, draft),
        result: eventInGrid(draft.title),
        recap: t('demo.agentTypingRecapCalendar', { name: contact.name }),
        item: draft.title,
      }),
    ]),
  };
}

function crmStop(context: ScriptContext): Stop {
  const { t } = context;
  // Under 90 characters: the discussion composer logs an editor error
  // around the hundredth typed character.
  const note = context.text({
    de: 'Liefertermin bestätigt, Unterlagen gehen morgen raus.',
    en: 'Delivery date confirmed, the documents go out tomorrow.',
  });

  return {
    part: 'crm',
    scene: scene('crm', t('demo.agentTypingSceneCrm'), [
      ...onlyWhen(
        openArea(context, 'companies'),
        (screen) =>
          // The company's page (`/company/<id>`) is not under the area's route.
          !/\/company\/[^/]+$/.test(screen.route())
      ),
      ...openCompanySteps(context, COMPANY),
      ...typedOnce(context, {
        exists: (screen) => noteSent(screen, note),
        caption: t('demo.agentTypingCrm', { company: COMPANY }),
        typing: noteSteps(context, note),
        result: byText(note, { contains: true }),
        recap: t('demo.agentTypingRecapCrm', { company: COMPANY }),
        item: COMPANY,
      }),
    ]),
  };
}

/** The areas in the order the pass goes through them. */
export function typingStops(context: ScriptContext): Stop[] {
  return [
    taskStop(context),
    documentStop(context),
    channelStop(context),
    mailStop(context),
    calendarStop(context),
    crmStop(context),
  ].filter((stop): stop is Stop => stop !== undefined);
}

const DONE: TranslationKey = 'demo.agentTypingDone';

function build(context: ScriptContext): AgentScene[] {
  // An area the demo hides is left out, and the pass goes on with the next.
  const scenes = typingStops(context)
    .filter((stop) => demoShows(stop.part))
    .map((stop) => stop.scene);
  const last = scenes.at(-1);
  if (!last) return [];
  return scenes.map((entry) =>
    entry === last
      ? { ...entry, steps: [...entry.steps, say(context.t(DONE))] }
      : entry
  );
}

export const TYPING_CHAPTER: AgentChapter = {
  id: 'durchtippen',
  titleKey: 'demo.agentChapterTypingTitle',
  summaryKey: 'demo.agentChapterTypingSummary',
  // Channels, calendar and CRM are driven on desktop only, as in their chapters.
  touch: false,
  names: ['durchtippen', 'tippen', 'typing tour', 'type through'],
  inTour: false,
  build,
};
