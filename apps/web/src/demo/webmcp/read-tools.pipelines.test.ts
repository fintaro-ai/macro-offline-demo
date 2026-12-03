import { beforeAll, describe, expect, it } from 'vitest';
import { loadDemoDomains } from '../handlers';
// The CRM pipelines, as a demo that serves them has them loaded.
import '../handlers/calendar-contacts-crm/crm/pipelines';
import { loadDemoSeeds, seedWorld } from '../seed';
import { setDemoStore } from '../store/current';
import { loadHooks } from '../store/hooks';
import { DemoStore } from '../store/store';
import { createReadTools } from './read-tools';
import type { DemoTool, ToolInput, ToolOutcome } from './types';

const store = new DemoStore('de');
let tools: DemoTool[] = [];

function call(name: string, input: ToolInput = {}): Promise<ToolOutcome> {
  const tool = tools.find((entry) => entry.name === name);
  if (!tool) throw new Error(`no tool ${name}`);
  return tool.run(input, new AbortController().signal);
}

beforeAll(async () => {
  setDemoStore(store);
  expect(await loadDemoDomains()).toEqual([]);
  expect(await loadDemoSeeds()).toEqual([]);
  await store.load({
    locale: 'de',
    version: 1,
    seed: seedWorld,
    hooks: loadHooks(),
  });
  tools = createReadTools(() => ({
    store,
    now: () => new Date(),
    view: () => ({
      route: '/companies',
      title: 'CRM',
      interfaceLanguage: 'de',
      theme: 'light',
      brand: 'Kira',
      liveAgent: 'available',
    }),
  }));
}, 120_000);

describe('CRM read tools where the demo serves pipelines', () => {
  it('names the deal stage as the pipeline board does', async () => {
    const list = await call('list_crm_companies', { query: 'Donautal' });
    const data = list.data as {
      items: { stage: string; pipeline: string }[];
    };

    expect(data.items[0]?.pipeline).toBe('Vertrieb DACH');
    expect(list.text).toMatch(/Deal stages: .*Qualifiziert, Angebot/);
    expect(list.text).toContain('pipeline: Vertrieb DACH');
    expect(list.text).toContain(`deal stage: ${data.items[0]?.stage}`);
  });

  it('filters by a stage name of the board', async () => {
    const all = await call('list_crm_companies', { limit: 20 });
    const first = (all.data as { items: { stage: string }[] }).items.find(
      (item) => item.stage
    );
    const byStage = await call('list_crm_companies', {
      stage: first?.stage ?? '',
      limit: 20,
    });
    const staged = byStage.data as {
      total: number;
      items: { stage: string }[];
    };

    expect(staged.total).toBeGreaterThan(0);
    expect(staged.items.every((item) => item.stage === first?.stage)).toBe(
      true
    );
  });
});
