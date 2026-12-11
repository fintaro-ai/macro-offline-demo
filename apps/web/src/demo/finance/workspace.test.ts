import { it, expect } from 'vitest';
import {
  tasksTable,
  COMPLETED,
} from '../handlers/tasks-projects-databases/tasks';
import { setValue, V } from '../handlers/tasks-projects-databases/properties';
import { SYS } from '../handlers/tasks-projects-databases/model';
import { DemoStore } from '../store/store';
import { memoryPersistence } from '../store/persistence';
import { bookings } from './ledger';
import { followUp, openTask, readLedger } from './workspace';

it('keeps task links scoped by user and quarter across reload, including completion', async () => {
  const persistence = memoryPersistence();
  const userId = 'macro|lena@alpenblick.example';
  async function load() {
    const store = new DemoStore('de');
    await store.load({
      locale: 'de',
      persistence,
      version: 1,
      hooks: [],
      seed: (locale, now) => ({
        locale,
        version: 1,
        seededAt: now.toISOString(),
        tables: {},
        kv: {},
        session: { signedIn: true, userId },
      }),
    });
    return store;
  }
  const store = await load();
  const quarter = 'Q4 2026';
  const row = bookings(quarter, readLedger(store, quarter))[0];
  expect(tasksTable(store).count()).toBe(0);
  const taskId = followUp(store, quarter, row);
  if (!taskId) throw Error('Expected an open follow-up');
  expect(followUp(store, quarter, row)).toBe(taskId);
  expect(tasksTable(store).count()).toBe(1);
  expect(readLedger(store, 'Q3 2026').tasks).toEqual({});
  await store.flush();
  const restored = await load();
  expect(openTask(restored, readLedger(restored, quarter), row.id)?.id).toBe(
    taskId
  );
  restored.setSession({
    signedIn: true,
    userId: 'macro|anna@alpenblick.example',
  });
  expect(readLedger(restored, quarter).tasks).toEqual({});
  restored.setSession({ signedIn: true, userId });
  setValue(
    restored,
    'DOCUMENT',
    taskId,
    SYS.STATUS,
    V.select(COMPLETED),
    userId
  );
  expect(
    openTask(restored, readLedger(restored, quarter), row.id)
  ).toBeUndefined();
  restored.setSession({ signedIn: false, userId: null });
  expect(followUp(restored, quarter, row)).toBeUndefined();
  expect(tasksTable(restored).count()).toBe(1);
});
