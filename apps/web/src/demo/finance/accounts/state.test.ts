import { PROPERTY_OPTION_IDS } from '@property/constants';
import { expect, it } from 'vitest';
import { SYS, TPD } from '../../handlers/tasks-projects-databases/model';
import { valueOf as propertyValue } from '../../handlers/tasks-projects-databases/properties';
import {
  taskStatus,
  tasksTable,
} from '../../handlers/tasks-projects-databases/tasks';
import { seedWorld } from '../../seed';
import '../../seed/auth';
import '../../seed/tasks-projects-databases';
import { ids } from '../../store/ids';
import { memoryPersistence } from '../../store/persistence';
import { DemoStore } from '../../store/store';
import { initialEntries } from './ledger';
import { receiptTask } from './state';

it('creates one native receipt task, without copying dates or priority from the closing task', async () => {
  const store = new DemoStore('de');
  await store.load({
    locale: 'de',
    version: 1,
    persistence: memoryPersistence(),
    seed: seedWorld,
    hooks: [],
  });
  const receipt = initialEntries.find((r) => r.id === 'B-1047')!;
  const template = ids.uuid('tpd:task:ja-belege');
  const tasks = tasksTable(store);
  const count = tasks.count();
  const events = store.table(TPD.activity).count();
  const key = receiptTask(store, receipt, 'Bitte Beleg prüfen.');
  const id = ids.uuid('tpd:task:' + key);
  // A second save must not overwrite the task; the draft stays open instead.
  expect(() => receiptTask(store, receipt, 'Zweiter Klick')).toThrow(
    'bereits vorhanden'
  );
  expect(tasks.count()).toBe(count + 1);
  expect(tasks.get(id)?.markdown).toBe('Bitte Beleg prüfen.');
  expect(taskStatus(store, id)).toBe(PROPERTY_OPTION_IDS.STATUS.NOT_STARTED);
  for (const field of [SYS.ASSIGNEES, SYS.PROJECT]) {
    expect(propertyValue(store, id, field)).toBeTruthy();
    expect(propertyValue(store, id, field)).toEqual(
      propertyValue(store, template, field)
    );
  }
  expect(propertyValue(store, id, SYS.DUE_DATE)).toBeNull();
  expect(propertyValue(store, id, SYS.PRIORITY)).toBeNull();
  expect(store.table(TPD.activity).count()).toBeGreaterThan(events);
  tasks.update(id, { deletedAt: new Date().toISOString() });
  expect(() => receiptTask(store, receipt, 'Wiederholen')).toThrow(
    'Papierkorb'
  );
});
