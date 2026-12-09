/**
 * The records scenes (form, database, email, channel): registered with titles
 * in both languages, plans made of known steps with texts in both languages,
 * and every plan played through its real adapter (in German and English, the
 * agents of the parallel scene merged by script time) into a real demo store
 * and stand-in editors, ending with the content the scene promises.
 */
import de from '@app/lib/i18n/locales/de';
import en from '@app/lib/i18n/locales/en';
import { readLayout } from '@macro-inc/collaboration/forms/layout';
import { createEditor, type LexicalEditor } from 'lexical';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { commsTables } from '../../../handlers/channels-calls-notifications/model';
import { openRoom } from '../../../handlers/documents-editors/sync/rooms';
import { DB } from '../../../handlers/tasks-projects-databases/databases-model';
import { formsTable } from '../../../handlers/tasks-projects-databases/forms';
import {
  optionLabel,
  type PropertyValue,
  valueOf as propertyValueOf,
  selectIds,
} from '../../../handlers/tasks-projects-databases/properties';
import { agentCountFor, liveScene, liveSceneCards } from '../../registry';
import {
  type AdapterEnv,
  type EditOp,
  type EditorAdapter,
  type LiveLocale,
  type LiveScene,
  type PlanStep,
  pickText,
} from '../../types';
import {
  CHANNEL_MESSAGE_TARGET,
  createChannelAdapter,
} from './adapters/channel';
import { createDatabaseAdapter } from './adapters/database';
import { dbIds } from './adapters/db-store';
import {
  createEmailComposeAdapter,
  MAIL_BODY,
  MAIL_SUBJECT,
  MAIL_TO,
} from './adapters/email-compose';
import { createFormAdapter, formIds } from './adapters/form';
import { composerText } from './adapters/lexical-compose';
import {
  freshWorld,
  loadWorldCode,
  type TestWorld,
  WORLD_LOAD_TIMEOUT_MS,
} from './adapters/test-world';
import { CHANNEL_UPDATE, UPDATE_PARTS } from './channel-update.scene';
import {
  COLUMNS,
  CUSTOMERS,
  DATABASE_CUSTOMERS,
} from './database-customers.scene';
import { EMAIL_REPLY, REPLY } from './email-reply.scene';
import {
  FORM_FEEDBACK,
  FORM_INTRO,
  FORM_TITLE,
  QUESTIONS,
} from './form-feedback.scene';
import { opsOf, typedStepsOf } from './plan';

const SCENES: readonly LiveScene[] = [
  FORM_FEEDBACK,
  DATABASE_CUSTOMERS,
  EMAIL_REPLY,
  CHANNEL_UPDATE,
];

const KNOWN_OPS: Record<string, readonly string[]> = {
  form: ['question', 'option', 'required', 'publish'],
  database: ['rename-column', 'column', 'row', 'cell'],
  email: ['field-done'],
  channel: [],
};

const TYPED_TARGETS: Record<string, RegExp> = {
  form: /^(section:(title|description)|help:[a-z]+)$/,
  database: /^$/,
  email: new RegExp(`^(${MAIL_TO}|${MAIL_SUBJECT}|${MAIL_BODY})$`),
  channel: new RegExp(`^${CHANNEL_MESSAGE_TARGET}$`),
};

const LOCALES: readonly LiveLocale[] = ['de', 'en'];

describe.each(SCENES)('$id', (scene) => {
  it('is registered, kebab-case and listed with its kind, agents and mode', () => {
    expect(liveScene(scene.id)).toBe(scene);
    expect(scene.id).toMatch(/^[a-z]+(-[a-z]+)+$/);
    const card = liveSceneCards().find((each) => each.id === scene.id);
    expect(card).toMatchObject({
      kind: scene.kind,
      agentCount: scene.agents.length,
      parallel: scene.parallel,
      fileType: scene.file.fileType,
    });
  });

  it('has titles and descriptions in both languages', () => {
    for (const key of [scene.titleKey, scene.descriptionKey]) {
      const [namespace, name] = key.split('.') as [string, string];
      const english = (en as Record<string, Record<string, unknown>>)[
        namespace
      ]?.[name];
      const german = (de as Record<string, Record<string, unknown>>)[
        namespace
      ]?.[name];
      expect(typeof english, key).toBe('string');
      expect(typeof german, key).toBe('string');
      expect(german, key).not.toBe(english);
    }
  });

  it('names the file in both languages and shows it on a route', () => {
    expect(scene.file.created).toBe(true);
    expect(scene.file.name.de.length).toBeGreaterThan(0);
    expect(scene.file.name.en.length).toBeGreaterThan(0);
    expect(scene.file.route({ touch: false })).toMatch(/^\/[a-z]/);
    expect(scene.file.route({ touch: true })).toMatch(/^\/[a-z]/);
  });

  it('gives every agent a timeline with a status and work, using only its adapter ops', () => {
    for (const agent of scene.agents) {
      const timeline = scene.timelines.find((each) => each.agent === agent.id);
      expect(timeline, agent.id).toBeDefined();
      const steps = timeline?.steps ?? [];
      expect(steps.some((step) => step.kind === 'status')).toBe(true);
      expect(
        steps.some((step) => step.kind === 'op' || step.kind === 'type')
      ).toBe(true);
      for (const operation of opsOf(steps)) {
        expect(KNOWN_OPS[scene.kind], operation.kind).toContain(operation.kind);
      }
      for (const step of typedStepsOf(steps)) {
        expect(step.target).toMatch(TYPED_TARGETS[scene.kind] as RegExp);
        expect(step.text.de.length).toBeGreaterThan(0);
        expect(step.text.en.length).toBeGreaterThan(0);
      }
      for (const step of steps) {
        if (step.kind === 'wait') expect(step.ms).toBeGreaterThan(0);
        if (step.kind === 'status') {
          expect(step.text.de.length).toBeGreaterThan(0);
          expect(step.text.en.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('keeps agentCountFor within what the scene allows', () => {
    expect(agentCountFor(scene, undefined)).toBe(scene.agents.length);
    expect(agentCountFor(scene, 99)).toBe(scene.agents.length);
    expect(agentCountFor(scene, 0)).toBe(scene.minAgents ?? 1);
  });
});

describe('the database scene runs two agents at once', () => {
  it('is parallel with Mara first and Jonas starting later', () => {
    expect(DATABASE_CUSTOMERS.parallel).toBe(true);
    expect(DATABASE_CUSTOMERS.agents.map((agent) => agent.id)).toEqual([
      'mara',
      'jonas',
    ]);
    const jonas = DATABASE_CUSTOMERS.timelines.find(
      (each) => each.agent === 'jonas'
    );
    expect(jonas?.startDelayMs ?? 0).toBeGreaterThan(0);
    expect(DATABASE_CUSTOMERS.minAgents).toBe(1);
  });

  it('never has two agents write the same cell at the same moment', () => {
    const seen = new Map<string, number>();
    for (const { time, operation } of scheduled(DATABASE_CUSTOMERS, 'en')) {
      if (operation.kind !== 'cell') continue;
      const key = `${operation.row}:${operation.col}`;
      const last = seen.get(key);
      if (last !== undefined) expect(time - last).toBeGreaterThan(300);
      seen.set(key, time);
    }
  });

  it('has Mara finish a row before Jonas works on it', () => {
    const ops = scheduled(DATABASE_CUSTOMERS, 'en');
    for (let row = 1; row <= CUSTOMERS.length; row += 1) {
      const maraLast = Math.max(
        ...ops
          .filter((each) => each.agent === 'mara' && each.operation.row === row)
          .map((each) => each.time)
      );
      const jonasFirst = Math.min(
        ...ops
          .filter(
            (each) => each.agent === 'jonas' && each.operation.row === row
          )
          .map((each) => each.time)
      );
      expect(jonasFirst, `row ${row}`).toBeGreaterThan(maraLast);
    }
  });
});

type Scheduled = {
  time: number;
  agent: string;
  operation: EditOp & Record<string, unknown>;
};

/** Every op and typed text of the scene's agents with its script time (waits only). */
function scheduled(
  scene: LiveScene,
  locale: LiveLocale,
  count = scene.agents.length
): Scheduled[] {
  const wanted = new Set(scene.agents.slice(0, count).map((agent) => agent.id));
  const all: Scheduled[] = [];
  for (const timeline of scene.timelines) {
    if (!wanted.has(timeline.agent)) continue;
    let time = timeline.startDelayMs ?? 0;
    for (const step of timeline.steps as readonly PlanStep[]) {
      if (step.kind === 'wait') time += step.ms;
      else if (step.kind === 'op') {
        all.push({
          time,
          agent: timeline.agent,
          operation: step.op as Scheduled['operation'],
        });
      } else if (step.kind === 'type') {
        all.push({
          time,
          agent: timeline.agent,
          operation: {
            kind: 'insert',
            target: step.target,
            text: pickText(step.text, locale),
          },
        });
      }
    }
  }
  // Stable: ops at the same script time keep their order.
  return all
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => a.entry.time - b.entry.time || a.index - b.index)
    .map(({ entry }) => entry);
}

async function play(
  scene: LiveScene,
  adapter: EditorAdapter,
  world: TestWorld,
  count = scene.agents.length
): Promise<void> {
  await adapter.prepare(scene.file, world.env);
  const agents = new Map(scene.agents.map((agent) => [agent.id, agent]));
  for (const { agent, operation } of scheduled(
    scene,
    world.env.locale,
    count
  )) {
    await adapter.apply(
      operation,
      agents.get(agent) as never,
      world.env as AdapterEnv
    );
  }
  adapter.finish(scene.file, world.env);
}

// The world's seeds and a fresh store are slow on a busy machine.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

beforeAll(loadWorldCode, WORLD_LOAD_TIMEOUT_MS);

describe.each(LOCALES)('plays through its adapter in %s', (locale) => {
  it('database-customers ends with six cleaned rows', async () => {
    const world = await freshWorld(locale);
    const adapter = createDatabaseAdapter({
      store: () => world.store,
      cellRect: () => undefined,
    });
    await play(DATABASE_CUSTOMERS, adapter, world);
    const dids = dbIds(DATABASE_CUSTOMERS.file.id);
    const text = (row: number, key: string) => {
      const column = DB.columns(world.store).get(dids.column(key));
      const value = propertyValueOf(
        world.store,
        dids.row(row),
        column?.definitionId ?? ''
      ) as PropertyValue | null;
      if (!value) return '';
      if (value.__typename === 'GraphqlSelectOptionPropertyValue') {
        return selectIds(value)
          .map((id) => optionLabel(world.store, id))
          .join(',');
      }
      return String(value.value ?? '');
    };
    CUSTOMERS.forEach((customer, index) => {
      const row = index + 1;
      expect(text(row, COLUMNS.name)).toBe(
        customer.fix.company ?? customer.company
      );
      expect(text(row, COLUMNS.city)).toBe(customer.fix.city ?? customer.city);
      expect(text(row, COLUMNS.country)).toBe(customer.fix.country);
      expect(text(row, COLUMNS.phone)).toBe(customer.fix.phone);
      expect(text(row, COLUMNS.employees)).toBe(String(customer.employees));
      expect(text(row, COLUMNS.status)).toBe(
        locale === 'de' ? 'Geprüft' : 'Checked'
      );
    });
  });

  it('database-customers with one agent leaves the raw values', async () => {
    const world = await freshWorld(locale);
    const adapter = createDatabaseAdapter({
      store: () => world.store,
      cellRect: () => undefined,
    });
    await play(DATABASE_CUSTOMERS, adapter, world, 1);
    const dids = dbIds(DATABASE_CUSTOMERS.file.id);
    const column = DB.columns(world.store).get(dids.column(COLUMNS.city));
    const value = propertyValueOf(
      world.store,
      dids.row(2),
      column?.definitionId ?? ''
    ) as PropertyValue | null;
    expect(value?.value).toBe(CUSTOMERS[1]?.city);
  });

  it('form-feedback ends with the questions, the help texts and a published form', async () => {
    const world = await freshWorld(locale);
    const adapter = createFormAdapter({
      store: () => world.store,
      settle: async () => undefined,
      rect: () => undefined,
    });
    await play(FORM_FEEDBACK, adapter, world);
    const fids = formIds(FORM_FEEDBACK.file.id);
    const room = await openRoom(fids.form, world.store);
    const layout = readLayout(room.doc);
    const section = layout.sections[0];
    expect(section?.title).toBe(pickText(FORM_TITLE, locale));
    expect(section?.description).toBe(pickText(FORM_INTRO, locale));
    expect(section?.questions?.map((q) => q.id)).toEqual(
      QUESTIONS.map((q) => fids.question(q.key))
    );
    for (const question of QUESTIONS) {
      const found = section?.questions?.find(
        (q) => q.id === fids.question(question.key)
      );
      expect(found?.required, question.key).toBe(Boolean(question.required));
      expect(found?.helpText, question.key).toBe(
        question.help ? pickText(question.help, locale) : ''
      );
    }
    const published = formsTable(world.store).get(fids.form)?.sections[0]
      ?.questions;
    expect(published).toHaveLength(QUESTIONS.length);
  }, 30_000);

  it('email-reply ends with a recipient, a subject and the whole reply in the body', async () => {
    const world = await freshWorld(locale);
    const to = document.createElement('input');
    const subject = document.createElement('input');
    const root = document.createElement('div');
    const editor: LexicalEditor = createEditor({
      onError: (error) => {
        throw error;
      },
    });
    editor.setRootElement(root);
    (root as unknown as { __lexicalEditor: LexicalEditor }).__lexicalEditor =
      editor;
    const adapter = createEmailComposeAdapter({
      store: () => world.store,
      to: () => to,
      subject: () => subject,
      body: () => root,
    });
    await play(EMAIL_REPLY, adapter, world);
    expect(to.value).toBe(pickText(REPLY.to, locale));
    expect(subject.value).toBe(pickText(REPLY.subject, locale));
    expect(composerText(editor)).toBe(
      [REPLY.intro, REPLY.points, REPLY.close]
        .map((part) => pickText(part, locale))
        .join('')
    );
  });

  it('channel-update ends with the update in the box and nothing posted', async () => {
    const world = await freshWorld(locale);
    const root = document.createElement('div');
    const editor: LexicalEditor = createEditor({
      onError: (error) => {
        throw error;
      },
    });
    editor.setRootElement(root);
    (root as unknown as { __lexicalEditor: LexicalEditor }).__lexicalEditor =
      editor;
    const adapter = createChannelAdapter({
      store: () => world.store,
      findComposer: () => root,
    });
    await play(CHANNEL_UPDATE, adapter, world);
    expect(composerText(editor)).toBe(
      Object.values(UPDATE_PARTS)
        .map((part) => pickText(part, locale))
        .join('')
    );
    const posted = commsTables(world.store).messages.list(
      (row) => row.parentId === CHANNEL_UPDATE.file.id && !row.deletedAt
    );
    expect(posted).toHaveLength(1);
  });
});
