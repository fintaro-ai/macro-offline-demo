import { formatLength } from '@app/features/time-tracking/core/format-length';
import { t } from '@app/lib/i18n';
import { match } from 'ts-pattern';
import { entryAction, entrySize, type FeedEntry } from './collapse-runs';
import type { ActivityAction } from './event';

type RecordMergedAction = Extract<ActivityAction, { kind: 'record-merged' }>;
type PropertyChangedAction = Extract<
  ActivityAction,
  { kind: 'property-changed' }
>;

/** Holds the place of a name the row renders itself, so a translated
 *  sentence can be split around it. */
const GAP = '\u0000';

/** The words of a sentence before and after its `GAP`. */
function aroundGap(sentence: string): { before: string; after: string } {
  const [before = '', after = ''] = sentence.split(GAP);
  return { before: before.trim(), after: after.trim() };
}

/** The phrase as the start of a line, for rows that name no actor. */
export function capitalize(value: string): string {
  return value.length === 0 ? value : value[0].toUpperCase() + value.slice(1);
}

/** "Old Co", "Old Co and Other", "Old Co, Other and 2 more". */
function mergedNames(action: RecordMergedAction): string {
  const names = action.merged.map(
    (record) => record.name ?? t('activity.someCompany')
  );
  if (names.length === 0) return t('activity.someCompany');
  if (names.length === 1) return names[0];
  if (names.length <= 3)
    return t('activity.namesAnd', {
      names: names.slice(0, -1).join(', '),
      last: names[names.length - 1],
    });
  return t('activity.namesAndMore', {
    names: names.slice(0, 2).join(', '),
    count: names.length - 2,
  });
}

/** What an action this build does not know is called: its raw tag. */
function humanizedTag(tag: string): string {
  return tag.replaceAll('_', ' ');
}

/**
 * How a feed entry reads: the action its line carries (a property run
 * collapses to its net change) and, for runs, the count suffix that follows
 * the entity ("5 times", "3 changes"). Singles carry no suffix.
 */
export function describeRun(entry: FeedEntry): {
  action: ActivityAction;
  countLabel: string | undefined;
} {
  const action = entryAction(entry);
  const size = entrySize(entry);
  if (size < 2) return { action, countLabel: undefined };
  return {
    action,
    countLabel: match(action.kind)
      .with('property-changed', () => t('activity.changes', { count: size }))
      .with('time-logged', () => t('activity.entries', { count: size }))
      .otherwise(() => t('activity.times', { count: size })),
  };
}

/**
 * Short verb phrase for one activity action, phrased to follow an actor
 * name: "Sarah <created this>". With a `count` of two or more the count is
 * folded into the phrase ("made 5 edits", "opened this 5 times") so a run
 * without a named entity never reads as "made an edit 5 times". Unknown
 * actions (rows written by a newer deployment) fall back to their humanized
 * raw tag rather than hiding the row.
 */
export function describeAction(action: ActivityAction, count = 1): string {
  return match(action)
    .with({ kind: 'task-added' }, () => t('activity.taskAdded', { count }))
    .with({ kind: 'task-removed' }, () => t('activity.taskRemoved', { count }))
    .with({ kind: 'created' }, () => t('activity.created', { count }))
    .with({ kind: 'edited' }, () => t('activity.edited', { count }))
    .with({ kind: 'opened' }, () => t('activity.opened', { count }))
    .with({ kind: 'deleted' }, () => t('activity.deleted', { count }))
    .with({ kind: 'messaged' }, () => t('activity.messaged', { count }))
    .with({ kind: 'email-sent' }, () => t('activity.emailed', { count }))
    .with({ kind: 'property-changed' }, () =>
      t('activity.propertyChanges', { count })
    )
    .with({ kind: 'participant-added' }, () =>
      t('activity.participantAdded', { count })
    )
    .with({ kind: 'participant-removed' }, () =>
      t('activity.participantRemoved', { count })
    )
    .with({ kind: 'call-started' }, () => t('activity.callStarted', { count }))
    .with({ kind: 'responded' }, () => t('activity.responded', { count }))
    .with({ kind: 'time-logged' }, (logged) =>
      t('activity.timeLogged', { count, length: formatLength(logged.minutes) })
    )
    .with({ kind: 'record-merged' }, (merge) =>
      t('activity.merged', { count, names: mergedNames(merge) })
    )
    .with({ kind: 'unknown' }, (unknown) =>
      t('activity.otherAction', { count, action: humanizedTag(unknown.tag) })
    )
    .exhaustive();
}

/** The whole sentence for an action on a named entity, with the entity left
 *  open as `GAP`. */
function entitySentence(action: ActivityAction): string {
  const entity = GAP;
  return match(action)
    .with({ kind: 'task-added' }, () => t('activity.taskAddedTo', { entity }))
    .with({ kind: 'task-removed' }, () =>
      t('activity.taskRemovedFrom', { entity })
    )
    .with({ kind: 'created' }, () => t('activity.createdEntity', { entity }))
    .with({ kind: 'edited' }, () => t('activity.editedEntity', { entity }))
    .with({ kind: 'opened' }, () => t('activity.openedEntity', { entity }))
    .with({ kind: 'deleted' }, () => t('activity.deletedEntity', { entity }))
    .with({ kind: 'messaged' }, () => t('activity.messagedIn', { entity }))
    .with({ kind: 'email-sent' }, () => t('activity.emailedIn', { entity }))
    .with({ kind: 'property-changed' }, () =>
      t('activity.propertyChangedOn', { entity })
    )
    .with({ kind: 'participant-added' }, () =>
      t('activity.participantAddedTo', { entity })
    )
    .with({ kind: 'participant-removed' }, () =>
      t('activity.participantRemovedFrom', { entity })
    )
    .with({ kind: 'call-started' }, () =>
      t('activity.callStartedIn', { entity })
    )
    .with({ kind: 'responded' }, () => t('activity.respondedTo', { entity }))
    .with({ kind: 'time-logged' }, (logged) =>
      t('activity.timeLoggedOn', {
        entity,
        length: formatLength(logged.minutes),
      })
    )
    .with({ kind: 'record-merged' }, (merge) =>
      t('activity.mergedInto', { entity, names: mergedNames(merge) })
    )
    .with({ kind: 'unknown' }, (unknown) =>
      t('activity.otherActionOn', {
        entity,
        action: humanizedTag(unknown.tag),
      })
    )
    .exhaustive();
}

/**
 * The verb for a row that names its entity: "<actor> <verb> [connector]
 * <entity> [ending]". Direct-object actions carry no connector ("created
 * *Doc*"); located actions carry the natural preposition, the last word
 * before the entity ("sent a message *in* #general", "changed Status *on*
 * *Doc*"). `ending` is what a language says after the entity, as German does
 * ("eine Nachricht in *#general* gesendet"); such a language can leave `verb`
 * empty.
 */
export function describeActionForEntity(action: ActivityAction): {
  verb: string;
  connector?: string;
  ending?: string;
} {
  const { before, after } = aroundGap(entitySentence(action));
  const lastSpace = before.lastIndexOf(' ');
  const ending = after || undefined;
  if (lastSpace === -1) return { verb: before, ending };
  return {
    verb: before.slice(0, lastSpace),
    connector: before.slice(lastSpace + 1),
    ending,
  };
}

/**
 * The words around the name of a changed property: "changed *Status*", and
 * in a language that ends on the verb, "*Status* geändert".
 */
export function describePropertyChange(action: PropertyChangedAction): {
  verb: string;
  ending?: string;
} {
  const cleared = action.to === null || action.to === undefined;
  const { before, after } = aroundGap(
    t(cleared ? 'activity.propertyCleared' : 'activity.propertyChanged', {
      property: GAP,
    })
  );
  return { verb: before, ending: after || undefined };
}

/** The helper verb a language puts between the actor's name and the action:
 *  German "hat", and "haben" for the viewer. English has none. */
export function actorHelperVerb(isViewer: boolean): string {
  return aroundGap(
    t(isViewer ? 'activity.viewerActs' : 'activity.actorActs', { name: GAP })
  ).after;
}
