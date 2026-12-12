/**
 * An agent account's home dashboard: Nova's answers in the shape the app's
 * dashboard client parses, in both locales; other accounts answer 404.
 *
 *   bunx vitest run --project demo src/demo/handlers/ai-agents-routines-search/agents/home-dashboard
 */
import { getDashboardResponse } from '@service-storage/generated/zod';
import { beforeAll, describe, expect, it } from 'vitest';
import { handleDemoRequest } from '../../../runtime/router';
import { loadDemoSeeds, seedWorld } from '../../../seed';
import { setDemoStore } from '../../../store/current';
import { loadHooks } from '../../../store/hooks';
import { macroUserId } from '../../../store/ids';
import { DemoStore } from '../../../store/store';
import type { DemoLocale } from '../../../store/types';
import { loadDemoDomains } from '../..';

const NOVA = macroUserId('nova@agents.demo.invalid');

beforeAll(async () => {
  for (const failures of await Promise.all([
    loadDemoSeeds(),
    loadDemoDomains(),
  ])) {
    expect(failures).toEqual([]);
  }
}, 120_000);

describe.each(['de', 'en'] as const)(
  'agent home dashboard (%s)',
  (locale: DemoLocale) => {
    beforeAll(async () => {
      const store = new DemoStore(locale);
      const world = seedWorld(locale, new Date());
      await store.load({
        locale,
        version: world.version,
        seed: () => world,
        hooks: loadHooks(),
      });
      setDemoStore(store);
    }, 120_000);

    const get = (userId: string) =>
      handleDemoRequest(
        new Request(
          `https://demo.invalid/dss/dashboards/home/${encodeURIComponent(userId)}`
        )
      );

    it("answers Nova's home dashboard in the shape the app client parses", async () => {
      const response = await get(NOVA);
      expect(response.status).toBe(200);

      const body = await response.json();
      const parsed = getDashboardResponse.parse(body);
      expect(parsed.ownerId).toBe(NOVA);
      expect(body.view.widgets.length).toBeGreaterThan(0);
      for (const widget of body.view.widgets) {
        expect(typeof widget.type).toBe('string');
      }
    });

    it('answers 404 for an account with no home dashboard', async () => {
      const response = await get(macroUserId('mara@agents.demo.invalid'));
      expect(response.status).toBe(404);
    });
  }
);
