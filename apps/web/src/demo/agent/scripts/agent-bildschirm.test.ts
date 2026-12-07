import { afterEach, describe, expect, it } from 'vitest';
import {
  type DesktopSnapshot,
  publishDesktop,
} from '../../handlers/ai-agents-routines-search/agents/screen-registry';
import { TABLES } from '../../handlers/ai-agents-routines-search/shared/tables';
import { TEAM_AGENTS_TABLE } from '../../handlers/auth/computers-model';
import { memoryPersistence } from '../../store/persistence';
import { DemoStore } from '../../store/store';
import type { DemoLocale, DemoWorld } from '../../store/types';
import { typedNote } from './agent-bildschirm';

function desktop(note: string): () => DesktopSnapshot {
  return () => ({
    fields: { note },
    focused: 'note',
    orders: [],
    driving: true,
    viewers: 1,
  });
}

/** Two agent teammates with a computer each: the seeded one and the hired one. */
function seed(locale: DemoLocale, now: Date): DemoWorld {
  return {
    version: 1,
    locale,
    seededAt: now.toISOString(),
    session: { signedIn: true, userId: 'viewer' },
    tables: {
      [TEAM_AGENTS_TABLE]: {
        'agent-nova': {
          id: 'agent-nova',
          agent: { name: 'Nova', userId: 'user-nova' },
        },
        'agent-lotta': {
          id: 'agent-lotta',
          agent: { name: 'Lotta', userId: 'user-lotta' },
        },
      },
      [TABLES.harnesses]: {
        'harness-nova': {
          id: 'harness-nova',
          team_agent_user_id: 'user-nova',
        },
        'harness-lotta': {
          id: 'harness-lotta',
          team_agent_user_id: 'user-lotta',
        },
      },
    },
    kv: {},
  };
}

async function loadedStore(): Promise<DemoStore> {
  const store = new DemoStore('de');
  await store.load({
    locale: 'de',
    version: 1,
    seed,
    hooks: [],
    persistence: memoryPersistence(),
  });
  return store;
}

afterEach(() => {
  publishDesktop('harness-nova', undefined);
  publishDesktop('harness-lotta', undefined);
});

describe('agent-bildschirm typedNote', () => {
  it('reads the hired agent’s desktop, not one opened earlier', async () => {
    const store = await loadedStore();
    publishDesktop('harness-nova', desktop('Nova’s order'));
    publishDesktop('harness-lotta', desktop('Bitte bis Donnerstag liefern'));

    expect(typedNote({ store })).toBe('Bitte bis Donnerstag liefern');
  });

  it('is undefined while the hired agent’s screen is closed', async () => {
    const store = await loadedStore();
    publishDesktop('harness-nova', desktop('Nova’s order'));

    expect(typedNote({ store })).toBeUndefined();
  });
});
