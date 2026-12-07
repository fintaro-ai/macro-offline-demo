import { beforeAll, describe, expect, it } from 'vitest';
import { loadDemoDomains } from '../../handlers';
import { TPD } from '../../handlers/tasks-projects-databases/model';
import type { SavedViewRow } from '../../handlers/tasks-projects-databases/saved-views';
import type { TaskRow } from '../../handlers/tasks-projects-databases/tasks';
import { loadDemoSeeds, seedWorld } from '../../seed';
import { setDemoStore } from '../../store/current';
import { loadHooks } from '../../store/hooks';
import { DemoStore } from '../../store/store';
import type { AgentStep, ScriptContext } from '../core/script';
import { FINTARO_PERSONA } from '../persona/persona';
import { PROJECTS_CHAPTER } from './projekte-und-board';

type Locale = 'de' | 'en';

const stores: Record<Locale, DemoStore> = {
  de: new DemoStore('de'),
  en: new DemoStore('en'),
};

const translate: ScriptContext['t'] = (key) => key;

function context(locale: Locale): ScriptContext {
  return {
    locale,
    language: locale,
    touch: false,
    t: translate,
    worldT: translate,
    text: (choice) => choice[locale],
    store: stores[locale],
    brands: { activeId: 'kit', kits: [] },
    now: () => new Date(2026, 11, 7, 10, 30),
    persona: FINTARO_PERSONA,
  };
}

function steps(locale: Locale): AgentStep[] {
  return PROJECTS_CHAPTER.build(context(locale)).flatMap(
    (scene) => scene.steps
  );
}

beforeAll(async () => {
  expect(await loadDemoDomains()).toEqual([]);
  expect(await loadDemoSeeds()).toEqual([]);
  for (const locale of ['de', 'en'] as const) {
    setDemoStore(stores[locale]);
    await stores[locale].load({
      locale,
      version: 1,
      seed: seedWorld,
      hooks: loadHooks(),
    });
  }
}, 240_000);

describe.each(['de', 'en'] as const)('the projects chapter in %s', (locale) => {
  it('walks the project, its Kanban, the team board and both timelines', () => {
    const scenes = PROJECTS_CHAPTER.build(context(locale));
    expect(scenes.map((scene) => scene.id)).toEqual([
      'open',
      'kanban',
      'team',
      'roadmap',
      'projects',
    ]);
  });

  it('opens only saved views the world has', () => {
    const names = new Set(
      stores[locale]
        .table<SavedViewRow>(TPD.savedViews)
        .list()
        .map((view) => view.name)
    );
    const opened = steps(locale).flatMap((step) =>
      step.kind === 'click' && step.label?.startsWith('open the view ')
        ? [step.label.slice('open the view '.length)]
        : []
    );
    expect(opened).toHaveLength(4);
    for (const name of opened) expect(names, name).toContain(name);
  });

  it('points at the card of a seeded task of Release 4.3', () => {
    const title =
      locale === 'de'
        ? 'Performance: Einsatzplan lädt in unter 1 Sekunde'
        : 'Performance: schedule loads in under 1 second';
    const task = stores[locale]
      .table<TaskRow>(TPD.tasks)
      .list((row) => row.name === title)[0];
    expect(task).toBeDefined();
    const card = steps(locale).find(
      (step) =>
        step.kind === 'moveTo' &&
        typeof step.target === 'object' &&
        step.target.by === 'data' &&
        step.target.name === 'kanban-card'
    );
    expect(card?.kind === 'moveTo' && card.target).toMatchObject({
      value: task!.id,
    });
  });
});
