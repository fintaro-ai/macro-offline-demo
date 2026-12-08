import { setDemoCallableUsers } from '@app/demo/settings/access';
import { TOKENS } from '@core/hotkey/tokens';
import { describe, expect, it, vi } from 'vitest';
import { CREATABLE_BLOCKS, useCreateCommands } from './Launcher';
import type { CreatableBlock } from './types';

const demo = vi.hoisted(() => ({ on: false, call: vi.fn() }));

vi.mock('@app/demo/mode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@app/demo/mode')>()),
  get DEMO_MODE() {
    return demo.on;
  },
}));
vi.mock('@app/demo/agent/call/call-person', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@app/demo/agent/call/call-person')
  >()),
  useCallPerson: () => demo.call,
}));
vi.mock('@solidjs/router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@solidjs/router')>()),
  useNavigate: () => () => undefined,
}));
vi.mock('./context/create-context', () => ({
  useCreateContext: () => ({ snapshot: () => undefined }),
}));

// Keep the actual shared create-menu entries, with all pilots enabled. Their
// action implementations are unrelated to shortcut selection.
vi.mock('@app/features/agents-view/primitives/open-composer', () => ({}));
vi.mock(
  '@app/features/block-spreadsheet/queries/create-spreadsheet',
  () => ({})
);
vi.mock('@app/features/block-ai/queries/create-ai', () => ({}));
vi.mock('@app/features/block-psd/queries/create-psd', () => ({}));
vi.mock('@app/features/block-fig/queries/create-fig', () => ({}));
vi.mock('@app/features/reminders/reminder-composer', () => ({}));
vi.mock('@app/lib/analytics/posthog', () => ({}));
vi.mock('@app/features/routines', () => ({}));
vi.mock('@block-md/observability', () => ({}));
vi.mock('@channel/CreateChannelModal', () => ({}));
vi.mock('@components/app/split-layout/layout', () => ({}));
vi.mock('@core/component/EntityIcon', () => ({
  getIconConfig: () => ({ icon: () => null }),
}));
vi.mock('@core/constant/featureFlags', () => ({
  ENABLE_BEARER_TOKEN_AUTH: false,
  enableAiEditor: 'ai',
  enableFigViewer: 'fig',
  enablePsdEditor: 'psd',
  enableReminders: 'reminders',
  isFeatureEnabled: () => true,
}));
vi.mock('@core/directive/focusInput', () => ({}));
vi.mock('@core/hotkey/hotkeys', () => ({}));
vi.mock('@core/hotkey/state', () => ({}));
vi.mock('@core/mobile/isMobile', () => ({}));
vi.mock('@core/util/create', () => ({}));
vi.mock('@macro-inc/lexical-core/markdown-golden', () => ({}));
vi.mock('@queries/storage/databases', () => ({}));
vi.mock('@queries/storage/forms', () => ({}));
vi.mock('@queries/storage/projects', () => ({}));
vi.mock('@ui', () => ({}));
vi.mock('@ui/components/Hotkey', () => ({}));
vi.mock('./mobile/MobileCreateSheet', () => ({}));

describe('create-menu keyboard shortcuts', () => {
  it('keeps every create shortcut reachable', () => {
    const enabled = CREATABLE_BLOCKS.filter((item) => item.enabled?.() ?? true);
    const bindings = new Map(enabled.map((item) => [item.hotkey, item]));

    // Registration overrides earlier entries with the same key. Both pilots
    // must survive, alongside every other available create action.
    expect(bindings.size).toBe(enabled.length);
    expect(bindings.get('l')).toMatchObject({
      blockName: 'database',
      hotkeyToken: TOKENS.create.database,
      altHotkeyToken: TOKENS.create.databaseNewSplit,
    });
    expect(bindings.get('b')).toMatchObject({
      blockName: 'spreadsheet',
      hotkeyToken: TOKENS.create.spreadsheet,
      altHotkeyToken: TOKENS.create.spreadsheetNewSplit,
    });
    expect(bindings.get('a')).toMatchObject({
      blockName: 'agent',
      hotkeyToken: TOKENS.create.agent,
    });
  });
});

describe('the demo call entry in the create menu', () => {
  const KIRA = { id: 'macro|kira@call-agents.demo.invalid', name: 'Kira' };
  const entryOf = (commands: CreatableBlock[]) =>
    commands.find((command) => command.id === 'CallPerson');

  it('is listed only while a call agent is callable', () => {
    demo.on = true;
    try {
      const entry = entryOf(useCreateCommands());
      expect(entry).toBeDefined();
      expect(entry?.enabled?.()).toBe(false);
      setDemoCallableUsers([KIRA]);
      expect(entry?.enabled?.()).toBe(true);
    } finally {
      setDemoCallableUsers([]);
      demo.on = false;
    }
  });

  it('is not part of a plain page', () => {
    expect(entryOf(useCreateCommands())).toBeUndefined();
  });
});
