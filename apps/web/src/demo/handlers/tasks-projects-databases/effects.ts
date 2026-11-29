/**
 * Server side effects of property writes, as the backend applies them:
 * Parent Task ⇔ Subtasks and Depends On ⇔ Blocking stay inverse, a write
 * bumps the entity's `updatedAt`, and every change becomes an activity
 * event (which also refreshes project lists and reads).
 */
import { recordActivity } from './activity';
import { initiativesTable } from './initiatives-model';
import { SYS } from './model';
import {
  onPropertyChange,
  putValue,
  referenceIds,
  taggedValue,
  V,
  valueOf,
} from './properties';
import { tasksTable } from './tasks';
import type { DemoStore } from '../../store/store';

function setRefs(
  store: DemoStore,
  taskId: string,
  definitionId: string,
  ids: string[]
) {
  putValue(
    store,
    'DOCUMENT',
    taskId,
    definitionId,
    ids.length ? V.refs('TASK', ...ids) : null
  );
}

function addRef(store: DemoStore, taskId: string, definitionId: string, id: string) {
  const current = referenceIds(valueOf(store, taskId, definitionId));
  if (!current.includes(id)) setRefs(store, taskId, definitionId, [...current, id]);
}

function removeRef(store: DemoStore, taskId: string, definitionId: string, id: string) {
  const current = referenceIds(valueOf(store, taskId, definitionId));
  if (current.includes(id))
    setRefs(store, taskId, definitionId, current.filter((other) => other !== id));
}

const INVERSES: Record<string, string> = {
  [SYS.SUBTASKS]: SYS.PARENT_TASK,
  [SYS.DEPENDS_ON]: SYS.BLOCKING,
  [SYS.BLOCKING]: SYS.DEPENDS_ON,
};

onPropertyChange((change) => {
  const { store, entityId, definitionId } = change;
  const task = tasksTable(store).get(entityId);
  const now = new Date().toISOString();

  if (task) {
    tasksTable(store).update(entityId, { updatedAt: now });
    const before = referenceIds(change.from);
    const after = referenceIds(change.to);
    const added = after.filter((id) => !before.includes(id) && id !== entityId);
    const removed = before.filter((id) => !after.includes(id));

    if (definitionId === SYS.PARENT_TASK) {
      for (const id of removed) removeRef(store, id, SYS.SUBTASKS, entityId);
      for (const id of added) addRef(store, id, SYS.SUBTASKS, entityId);
    } else if (INVERSES[definitionId]) {
      const inverse = INVERSES[definitionId]!;
      for (const id of removed) {
        if (inverse === SYS.PARENT_TASK) setRefs(store, id, SYS.PARENT_TASK, []);
        else removeRef(store, id, inverse, entityId);
      }
      for (const id of added) {
        if (inverse === SYS.PARENT_TASK) {
          const previous = referenceIds(valueOf(store, id, SYS.PARENT_TASK))[0];
          if (previous && previous !== entityId)
            removeRef(store, previous, SYS.SUBTASKS, id);
          setRefs(store, id, SYS.PARENT_TASK, [entityId]);
        } else {
          addRef(store, id, inverse, entityId);
        }
      }
    }
  } else if (initiativesTable(store).get(entityId)) {
    initiativesTable(store).update(entityId, { updatedAt: now });
  }

  if (!task && !initiativesTable(store).get(entityId)) return;
  recordActivity(store, {
    actorId: change.actorId,
    entityType: task ? 'DOCUMENT' : 'INITIATIVE',
    entityId,
    action: {
      __typename: 'GraphqlActivityPropertyChanged',
      property: definitionId,
      from: taggedValue(change.from),
      to: taggedValue(change.to),
    },
  });
  if (task && definitionId === SYS.PROJECT) {
    for (const projectId of referenceIds(change.to)) {
      recordActivity(store, {
        actorId: change.actorId,
        entityType: 'INITIATIVE',
        entityId: projectId,
        action: { __typename: 'GraphqlActivityTaskAdded', nothing: true },
      });
    }
    for (const projectId of referenceIds(change.from)) {
      recordActivity(store, {
        actorId: change.actorId,
        entityType: 'INITIATIVE',
        entityId: projectId,
        action: { __typename: 'GraphqlActivityTaskRemoved', nothing: true },
      });
    }
  }
});
