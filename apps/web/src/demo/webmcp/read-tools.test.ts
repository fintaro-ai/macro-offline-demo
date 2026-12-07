import { beforeAll, describe, expect, it } from 'vitest';
import { loadDemoDomains } from '../handlers';
import { loadDemoSeeds, seedWorld } from '../seed';
import { setDemoStore } from '../store/current';
import { loadHooks } from '../store/hooks';
import { DemoStore } from '../store/store';
import { type CurrentView, createReadTools } from './read-tools';
import type { DemoTool, ToolInput, ToolOutcome } from './types';

const VIEW: CurrentView = {
  route: '/home',
  title: 'Home',
  interfaceLanguage: 'de',
  theme: 'light',
  brand: 'Kira',
  liveAgent: 'available',
};

const store = new DemoStore('de');
let tools: DemoTool[] = [];

function call(name: string, input: ToolInput = {}): Promise<ToolOutcome> {
  const tool = tools.find((entry) => entry.name === name);
  if (!tool) throw new Error(`no tool ${name}`);
  return tool.run(input, new AbortController().signal);
}

type Listed<T> = { total: number; items: T[] };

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
    view: () => VIEW,
  }));
}, 120_000);

describe('the read tools over the seeded German workspace', () => {
  it('names every tool within the budgets agents are given', () => {
    expect(tools.map((tool) => tool.name)).toEqual([
      'search_workspace',
      'list_tasks',
      'get_task',
      'list_documents',
      'get_document',
      'list_mail_threads',
      'get_mail_thread',
      'list_channels',
      'list_channel_messages',
      'list_calendar_events',
      'list_crm_companies',
      'get_crm_company',
      'get_current_view',
    ]);
    for (const tool of tools) {
      expect(tool.name).toMatch(/^[a-z_]{1,30}$/);
      expect(tool.description.length).toBeLessThanOrEqual(500);
      expect(tool.kind).toBe('read');
      expect(tool.consequential).toBe(false);
      for (const property of Object.values(tool.inputSchema.properties)) {
        expect(property.description.length).toBeLessThanOrEqual(150);
      }
    }
  });

  it('finds the Donautal offer across mail, CRM and documents', async () => {
    const outcome = await call('search_workspace', { query: 'Donautal' });
    const data = outcome.data as Listed<{ type: string; name: string }>;

    expect(outcome.ok).toBe(true);
    expect(data.items.map((item) => item.type)).toEqual(
      expect.arrayContaining(['company', 'mail'])
    );
    expect(outcome.text).toContain('Donautal Logistik AG');
    expect(outcome.text.length).toBeLessThanOrEqual(2000);
  });

  it('keeps a search to the kind that was asked for', async () => {
    const outcome = await call('search_workspace', {
      query: 'Offline',
      type: 'task',
    });
    const data = outcome.data as Listed<{ type: string; name: string }>;

    expect(data.items.length).toBeGreaterThan(0);
    expect(data.items.every((item) => item.type === 'task')).toBe(true);
    expect(data.items[0]?.name).toContain('Offline-Modus');
  });

  it('lists open tasks and reads one by its number', async () => {
    const open = await call('list_tasks', { limit: 3 });
    const openData = open.data as Listed<{ number: string; done: boolean }>;
    expect(openData.items).toHaveLength(3);
    expect(openData.items.every((task) => !task.done)).toBe(true);

    const all = await call('list_tasks', { status: 'all', limit: 1 });
    expect((all.data as Listed<unknown>).total).toBe(125);

    const task = await call('get_task', { task: 'ALP-1' });
    expect(task.ok).toBe(true);
    expect(task.text).toContain('Offline-Modus Techniker-App');
    expect(task.text).toContain('Description:');
  });

  it('filters tasks by the person they are assigned to', async () => {
    const outcome = await call('list_tasks', {
      assignee: 'Max',
      status: 'all',
    });
    const data = outcome.data as Listed<{ assignees: string[] }>;

    expect(data.items.length).toBeGreaterThan(0);
    for (const task of data.items) {
      expect(task.assignees.join(' ')).toContain('Max');
    }
  });

  it('lists documents without tasks and reads the text of one', async () => {
    const list = await call('list_documents', { query: 'Jour fixe' });
    const data = list.data as Listed<{ id: string; name: string }>;
    expect(data.items.length).toBeGreaterThan(0);

    const document = await call('get_document', {
      document: data.items[0]?.id ?? '',
    });
    expect(document.ok).toBe(true);
    expect(document.text).toContain('Text:');
  });

  it('lists the inbox newest first and reads a thread by words of its subject', async () => {
    const list = await call('list_mail_threads', { limit: 20 });
    const data = list.data as Listed<{ subject: string; date: string }>;
    const dates = data.items.map((item) => item.date);
    expect(data.items.length).toBeGreaterThan(3);
    expect(dates).toEqual([...dates].sort().reverse());

    const thread = await call('get_mail_thread', {
      thread: 'Flottenmodul 120 Lizenzen',
    });
    expect(thread.ok).toBe(true);
    expect(thread.text).toContain('donautal-logistik.example');
  });

  it('reads a channel by name, with or without the hash', async () => {
    const channels = await call('list_channels', { kind: 'channel' });
    expect(channels.text).toContain('vertrieb');

    const messages = await call('list_channel_messages', {
      channel: '#vertrieb',
      limit: 5,
    });
    const data = messages.data as Listed<{ from: string; text: string }>;
    expect(messages.ok).toBe(true);
    expect(data.items.length).toBeGreaterThan(0);
    expect(data.items.length).toBeLessThanOrEqual(5);
    expect(data.items.every((item) => item.from && item.text)).toBe(true);
  });

  it('lists the coming week of the calendar in order', async () => {
    const outcome = await call('list_calendar_events', { limit: 20 });
    const data = outcome.data as Listed<{ day: string; time: string }> & {
      from: string;
      to: string;
    };

    expect(data.items.length).toBeGreaterThan(0);
    const days = data.items.map((item) => item.day);
    expect(days).toEqual([...days].sort());
    expect(days.every((day) => day >= data.from && day <= data.to)).toBe(true);
  });

  it('lists CRM companies with their deal stage and reads one with its contacts', async () => {
    const list = await call('list_crm_companies', { query: 'Donautal' });
    const data = list.data as Listed<{
      name: string;
      stage: string;
      stages: string[];
      pipeline: string;
    }>;
    expect(data.items[0]?.name).toBe('Donautal Logistik AG');
    // The seed puts Donautal in a sales pipeline: the stage is the one its
    // board names, among that pipeline's stages.
    expect(data.items[0]?.pipeline).not.toBe('');
    expect(data.items[0]?.stages).toContain(data.items[0]?.stage);
    expect(list.text).toContain(`Deal stages: `);
    expect(list.text).toContain(`deal stage: ${data.items[0]?.stage}`);

    const byStage = await call('list_crm_companies', {
      stage: data.items[0]?.stage ?? '',
      limit: 20,
    });
    const staged = byStage.data as Listed<{ stage: string }>;
    expect(
      staged.items.every((item) => item.stage === data.items[0]?.stage)
    ).toBe(true);

    const company = await call('get_crm_company', { company: 'donautal' });
    expect(company.text).toContain('Markus Ebner');
  });

  it('describes the page and who is signed in', async () => {
    const outcome = await call('get_current_view');
    expect(outcome.text).toContain('route: /home');
    expect(outcome.text).toContain('signed in as: Lena Hofer');
    expect(outcome.text).toContain('content language: de');
  });

  it('answers a name that matches nothing or several with what to do next', async () => {
    const none = await call('get_task', { task: 'gibt es nicht 4711' });
    expect(none.ok).toBe(false);
    expect(none.text).toContain('list_tasks');

    const several = await call('get_crm_company', { company: 'a' });
    expect(several.ok).toBe(false);
    expect(several.text).toContain('Several companys match');
  });

  it('refuses arguments the schema does not allow', async () => {
    await expect(call('list_tasks', { status: 'later' })).rejects.toThrow(
      '"status" must be one of: open, done, all.'
    );
    await expect(call('search_workspace', {})).rejects.toThrow(
      '"query" is required.'
    );
    await expect(call('list_tasks', { colour: 'red' })).rejects.toThrow(
      'Unknown argument "colour"'
    );
    await expect(
      call('list_calendar_events', { from: '2026-02-30' })
    ).rejects.toThrow('"from" must be a date as YYYY-MM-DD.');
  });

  it('has nothing to read while nobody is signed in', async () => {
    const session = store.session;
    store.setSession({ signedIn: false, userId: null });
    try {
      const outcome = await call('list_mail_threads');
      expect(outcome.ok).toBe(false);
      expect(outcome.text).toContain('Nobody is signed in');
    } finally {
      store.setSession(session);
    }
  });
});
