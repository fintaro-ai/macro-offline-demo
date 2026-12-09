/**
 * The demo's Home widgets, which carry the HTML pages added as dashboards:
 * they list in order, keep their settings (a tile's height), reorder, drop
 * out when the item can't be opened, never take more than Home holds, and
 * survive the world being saved and loaded again.
 *
 *   bunx vitest run --project demo src/demo/handlers/home-widgets
 */
import type { HomeWidgetsResponse } from '@service-storage/generated/schemas/homeWidgetsResponse';
import { beforeAll, describe, expect, it } from 'vitest';
import { handleDemoRequest } from '../../runtime/router';
import { loadDemoSeeds, seedWorld } from '../../seed';
import { setDemoStore } from '../../store/current';
import { loadHooks } from '../../store/hooks';
import { ids } from '../../store/ids';
import { DemoStore } from '../../store/store';
import type { DemoLocale } from '../../store/types';
import { loadDemoDomains } from '..';
import { documentsTable } from '../documents-editors/model';
import { HOME_WIDGETS_KEY, MAX_WIDGETS } from '.';

const PAGES = [
  'artefakt-pipeline',
  'artefakt-support-kpis',
  'artefakt-projektstatus',
  'artefakt-liquiditaet',
  'artefakt-roi-rechner',
].map((key) => ids.uuid(`doc:${key}`));

beforeAll(async () => {
  for (const failures of await Promise.all([
    loadDemoSeeds(),
    loadDemoDomains(),
  ])) {
    expect(failures).toEqual([]);
  }
}, 120_000);

describe.each(['de', 'en'] as const)(
  'home widgets (%s)',
  (locale: DemoLocale) => {
    let store: DemoStore;

    beforeAll(async () => {
      store = new DemoStore(locale);
      const world = seedWorld(locale, new Date());
      await store.load({
        locale,
        version: world.version,
        seed: () => world,
        hooks: loadHooks(),
      });
      setDemoStore(store);
    }, 120_000);

    const call = (method: string, path: string, body?: unknown) =>
      handleDemoRequest(
        new Request(`https://demo.invalid/dss${path}`, {
          method,
          body: body === undefined ? undefined : JSON.stringify(body),
          headers: { 'content-type': 'application/json' },
        })
      );
    const list = async () =>
      (
        (await (
          await call('GET', '/home-widgets')
        ).json()) as HomeWidgetsResponse
      ).widgets;
    const add = (itemId: string, settings: object = {}) =>
      call('POST', '/home-widgets', {
        entityType: 'document',
        entityId: itemId,
        settings,
      });
    const clear = () => {
      for (const key of Object.keys(store.world.kv)) {
        if (key.startsWith(HOME_WIDGETS_KEY)) store.kv.delete(key);
      }
    };

    it('starts empty and lists an added page as an HTML document, last', async () => {
      clear();
      expect(await list()).toEqual([]);

      expect((await add(PAGES[0]!)).status).toBe(204);
      expect((await add(PAGES[1]!)).status).toBe(204);
      const widgets = await list();
      expect(widgets.map((widget) => widget.itemId)).toEqual([
        PAGES[0],
        PAGES[1],
      ]);
      expect(widgets[0]).toMatchObject({
        itemType: 'document',
        fileType: 'html',
        settings: {},
        name: expect.any(String),
        ownerId: expect.any(String),
      });
    });

    it('adds a page once', async () => {
      clear();
      await add(PAGES[0]!);
      await add(PAGES[0]!);
      expect(await list()).toHaveLength(1);
    });

    it('keeps a tile height, replacing the settings it was given', async () => {
      clear();
      await add(PAGES[0]!);
      expect(
        (await call('PATCH', `/home-widgets/${PAGES[0]}`, { height: 480 }))
          .status
      ).toBe(204);
      expect((await list())[0]?.settings).toEqual({ height: 480 });
      expect(
        (await call('PATCH', `/home-widgets/${PAGES[3]}`, { height: 240 }))
          .status
      ).toBe(404);
    });

    it('reorders, keeping widgets the order leaves out last', async () => {
      clear();
      for (const id of PAGES.slice(0, 3)) await add(id);
      await call('PUT', '/home-widgets/order', {
        itemIds: [PAGES[2], PAGES[0]],
      });
      expect((await list()).map((widget) => widget.itemId)).toEqual([
        PAGES[2],
        PAGES[0],
        PAGES[1],
      ]);
    });

    it('removes a page, and removing one that is not there is fine', async () => {
      clear();
      await add(PAGES[0]!);
      await add(PAGES[1]!);
      expect((await call('DELETE', `/home-widgets/${PAGES[0]}`)).status).toBe(
        204
      );
      expect((await call('DELETE', `/home-widgets/${PAGES[0]}`)).status).toBe(
        204
      );
      expect((await list()).map((widget) => widget.itemId)).toEqual([PAGES[1]]);
    });

    it('answers 409 when Home is full and 404 for what does not exist', async () => {
      clear();
      for (let at = 0; at < MAX_WIDGETS; at++) {
        const id = ids.uuid(`doc:home-widgets-fill-${at}`);
        documentsTable(store).upsert({
          ...documentsTable(store).get(PAGES[0]!)!,
          id,
          name: `Seite ${at}`,
        });
        expect((await add(id)).status).toBe(204);
      }
      expect((await add(PAGES[0]!)).status).toBe(409);
      expect((await add('00000000-0000-4000-8000-000000000000')).status).toBe(
        404
      );
      expect(
        (await call('POST', '/home-widgets', { entityType: 'canvas' })).status
      ).toBe(400);
    });

    it('lists only what the viewer can still open', async () => {
      clear();
      await add(PAGES[0]!);
      await add(PAGES[1]!);
      documentsTable(store).update(PAGES[0]!, {
        deletedAt: new Date().toISOString(),
      });
      expect((await list()).map((widget) => widget.itemId)).toEqual([PAGES[1]]);
      documentsTable(store).update(PAGES[0]!, { deletedAt: null });
    });

    it('is part of the saved world, so a reload keeps it', async () => {
      clear();
      await add(PAGES[2]!);
      await call('PATCH', `/home-widgets/${PAGES[2]}`, { height: 640 });
      const saved = JSON.parse(JSON.stringify(store.world.kv));
      const [key] = Object.keys(saved).filter((each) =>
        each.startsWith(HOME_WIDGETS_KEY)
      );
      expect(saved[key!]).toEqual([
        expect.objectContaining({
          itemId: PAGES[2],
          settings: { height: 640 },
        }),
      ]);
    });
  }
);
