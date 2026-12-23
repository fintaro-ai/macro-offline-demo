/**
 * One customer case told through the whole Kira world: three questions by
 * mail in the morning, a draft that answers what is known and marks the rest
 * as open, a question handed to a colleague in the customer's channel with a
 * time, the offer's approval, the customer's call in the afternoon, the guide
 * and the short list for the start, and the invoice for the workshop's supplies.
 * Everything is invented.
 *
 * Only the Kira pack carries it: the seeds of the other domains ask
 * `kiraDay(ctx.pack)` and merge its rows with `mergeByKey`, so every other
 * brand's world stays exactly as it was.
 */
import type { SeedChannel } from '../channels-calls-notifications/channels';
import type { DemoDocSpec } from '../documents-editors/types';
import type { ThreadSpec } from '../email/build';
import type { TaskSeed } from '../tasks-projects-databases/work';
import type { DemoText, DemoWorldPack } from '../world';
import { KIRA_PACK } from '../world/kira';
import {
  DAY_CUSTOMER,
  DAY_CUSTOMER_MAIL,
  DAY_GUIDE,
  DAY_GUIDE_QUESTIONS,
  DAY_STANDINGS,
  DAY_SUGGESTIONS,
  DAY_TEAM_YESTERDAY,
  type DayGuideQuestion,
  type DayStanding,
  type DayStart,
  type DayState,
  type DaySuggestion,
  dayReplyNote,
} from './assistant';
import { DAY_CALL, type DayCall } from './call';
import { DAY_DOCUMENTS } from './document';
import { DAY_REPLIES, type DayReply } from './replies';
import { DAY_CHANNEL, DAY_TASKS } from './team';
import { DAY_THREADS } from './threads';

export type { DayReply, DayStanding, DaySuggestion };

export type KiraDay = {
  threads: readonly ThreadSpec[];
  /** The customer's channel, listed first in the Customers & deals section. */
  channel: SeedChannel;
  tasks: readonly TaskSeed[];
  /** The customer's phone call in the afternoon. */
  call: DayCall;
  documents: readonly DemoDocSpec[];
  suggestions: readonly DaySuggestion[];
  /** Seeded suggestions the day's own ones stand in for. */
  omittedSuggestions: readonly string[];
  /** The customer's company key, and the key of their thread in the mail seed. */
  customer: string;
  customerMail: string;
  /** The words around the prepared replies, by the same kind of key. */
  replies: Readonly<Record<string, DayReply>>;
  /** The note on the draft in the customer's thread. */
  replyNote: (start: DayStart) => DemoText;
  /** The answer to where things stand with a customer, by company key. */
  standings: Readonly<Record<string, (state: DayState) => DayStanding>>;
  /** What the team agreed on the day before. */
  teamYesterday: DemoText;
  /** The guide by fragments of its name, and what a branch asks about it. */
  guide: string[][];
  guideQuestions: readonly DayGuideQuestion[];
};

const KIRA_DAY: KiraDay = {
  threads: DAY_THREADS,
  channel: DAY_CHANNEL,
  tasks: DAY_TASKS,
  call: DAY_CALL,
  documents: DAY_DOCUMENTS,
  suggestions: DAY_SUGGESTIONS,
  omittedSuggestions: [
    'reply-donautal',
    'review-donautal-offer',
    'follow-up-kaltenbach',
    'invoices-moser',
    'routine-follow-up',
  ],
  customer: DAY_CUSTOMER,
  customerMail: DAY_CUSTOMER_MAIL,
  replies: DAY_REPLIES,
  replyNote: dayReplyNote,
  standings: DAY_STANDINGS,
  teamYesterday: DAY_TEAM_YESTERDAY,
  guide: DAY_GUIDE,
  guideQuestions: DAY_GUIDE_QUESTIONS,
};

/** The example day, in the Kira world only. */
export function kiraDay(pack: DemoWorldPack): KiraDay | undefined {
  return pack.id === KIRA_PACK.id ? KIRA_DAY : undefined;
}

/** `base` with `extra` in front; an extra replaces the row of the same key. */
export function mergeByKey<T extends { key: string }>(
  base: readonly T[],
  extra: readonly T[] | undefined
): readonly T[] {
  if (!extra?.length) return base;
  const replaced = new Set(extra.map((row) => row.key));
  return [...extra, ...base.filter((row) => !replaced.has(row.key))];
}
