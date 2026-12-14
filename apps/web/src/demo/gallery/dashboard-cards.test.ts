import { describe, expect, it } from 'vitest';
import type { PartialDictionary } from '../../lib/i18n/dictionary';
import de from '../../lib/i18n/locales/de';
import en from '../../lib/i18n/locales/en';
import { NOVA_USER_ID } from '../seed/agent-teammates';
import { ids } from '../store/ids';
import {
  DASHBOARD_BUILDER_PATH,
  DASHBOARD_CARDS,
  DASHBOARD_LIVE_PATH,
  WORKSPACE_DASHBOARD_PATH,
} from './dashboard-cards';
import {
  cardOffered,
  OVERVIEW_CARDS,
  OVERVIEW_SECTION_LABELS,
  OVERVIEW_SECTIONS,
  type OverviewEnv,
  pageHref,
} from './overview-cards';

const GERMAN: PartialDictionary = de;

function message(dictionary: PartialDictionary, key: string): unknown {
  const [namespace = '', name = ''] = key.split('.');
  return (dictionary as Record<string, Record<string, unknown>>)[namespace]?.[
    name
  ];
}

function card(id: string) {
  const found = DASHBOARD_CARDS.find((entry) => entry.id === id);
  if (!found) throw new Error(`no card ${id}`);
  return found;
}

describe('dashboard cards', () => {
  it('form their own section right after the features', () => {
    const features = OVERVIEW_SECTIONS.indexOf('features');
    expect(OVERVIEW_SECTIONS[features + 1]).toBe('dashboards');
    for (const entry of DASHBOARD_CARDS) {
      expect(entry.section).toBe('dashboards');
      expect(entry.isNew).toBe(true);
      expect(OVERVIEW_CARDS).toContainEqual(entry);
    }
    expect(
      OVERVIEW_CARDS.filter((entry) => entry.section === 'dashboards')
    ).toHaveLength(DASHBOARD_CARDS.length);
  });

  it('name every card and the section in both languages', () => {
    const keys = [
      ...DASHBOARD_CARDS.flatMap((entry) => [entry.title, entry.hint]),
      OVERVIEW_SECTION_LABELS.dashboards.title,
      OVERVIEW_SECTION_LABELS.dashboards.hint,
    ];
    for (const key of keys) {
      expect(message(en, key), `en ${key}`).toBeTypeOf('string');
      expect(message(GERMAN, key), `de ${key}`).toBeTypeOf('string');
    }
  });

  it('open the builder, the live scene and the workspace dashboard as pages', () => {
    expect(card('dashboard-builder').action).toEqual({
      kind: 'page',
      path: DASHBOARD_BUILDER_PATH,
    });
    const builder = new URL(
      pageHref('https://example.test/demo/?demo-tools', DASHBOARD_BUILDER_PATH)
    );
    // The builder takes its parameter only on the Agents route, in Macro's
    // own interface.
    expect(builder.searchParams.get('demo-dashboard-builder')).toBe('1');
    expect(builder.searchParams.get('workspace-shell')).toBe('off');
    expect(builder.hash).toBe('#/agents');

    expect(card('dashboard-live').action).toEqual({
      kind: 'page',
      path: DASHBOARD_LIVE_PATH,
    });
    expect(
      new URL(
        pageHref('https://example.test/demo/', DASHBOARD_LIVE_PATH)
      ).searchParams.get('demo-live')
    ).toBe('html-dashboard');

    const workspace = new URL(
      pageHref('https://example.test/demo/', WORKSPACE_DASHBOARD_PATH)
    );
    expect(workspace.searchParams.has('workspace-shell')).toBe(true);
    expect(workspace.hash).toBe('#/workspace/dashboard');
  });

  it('open the seeded HTML dashboards and the agent profile in the app', () => {
    for (const [id, key] of [
      ['dashboard-cashflow', 'artefakt-liquiditaet'],
      ['dashboard-roi', 'artefakt-roi-rechner'],
      ['dashboard-pipeline', 'artefakt-pipeline'],
    ] as const) {
      expect(card(id).action).toEqual({
        kind: 'route',
        route: `/code/${ids.uuid(`doc:${key}`)}`,
      });
    }
    expect(card('dashboard-agent').action).toEqual({
      kind: 'route',
      route: `/agent-accounts/${encodeURIComponent(NOVA_USER_ID)}`,
    });
  });

  it('hide with the part they open', () => {
    const without = (hidden: string): OverviewEnv => ({
      agent: true,
      hosted: false,
      live: false,
      part: (id) => id !== hidden,
    });
    const offered = (env: OverviewEnv) =>
      DASHBOARD_CARDS.filter((entry) => cardOffered(entry, env)).map(
        (entry) => entry.id
      );
    expect(offered(without('agents'))).not.toContain('dashboard-builder');
    expect(offered(without('agents'))).not.toContain('dashboard-agent');
    expect(offered(without('drive'))).not.toContain('dashboard-cashflow');
    expect(offered(without('drive'))).not.toContain('dashboard-live');
    // The workspace dashboard needs no part, and nothing needs the hosted site.
    expect(offered(without('agents'))).toContain('dashboard-workspace');
    expect(offered(without('nothing'))).toHaveLength(DASHBOARD_CARDS.length);
  });
});
