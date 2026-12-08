/**
 * The user card's actions. In a demo build the page's call agent is called
 * from the card (its Call action, after DM) and has no Copy email; a plain
 * build has neither and never runs the demo's call hook.
 *
 *   bunx vitest run src/lib/core/component/userCardActions.test.ts
 */
import { setDemoCallableUsers } from '@app/demo/settings/access';
import type { Accessor } from 'solid-js';
import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  type UserCardAction,
  type UserCardTarget,
  useUserCardActions,
} from './userCardActions';

const mocks = vi.hoisted(() => ({
  demo: { on: false },
  callPerson: vi.fn(async (_recipientId: string, _options?: unknown) => {}),
  useCallPerson: vi.fn(),
  openDm: vi.fn(async (_recipientId: string, _options?: unknown) => {}),
}));

vi.mock('@app/demo/mode', () => ({
  get DEMO_MODE() {
    return mocks.demo.on;
  },
}));

vi.mock('@app/demo/agent/call/call-person', () => ({
  useCallPerson: mocks.useCallPerson,
}));

vi.mock('@app/features/agent-dashboards/agent-profile', () => ({
  useAgentProfile: () => ({ profileOf: () => undefined, open: vi.fn() }),
}));

vi.mock('@app/features/agent-screen/screen-user-action', () => ({
  createScreenUserCardAction: () => () => undefined,
}));

vi.mock('@app/features/crm/crm-user-action', () => ({
  createCrmUserCardAction: () => () => undefined,
}));

vi.mock('@app/features/settings/bot-settings-user-action', () => ({
  createBotSettingsUserCardAction: () => () => undefined,
}));

vi.mock('@app/lib/i18n', () => ({
  t: (key: string) => key,
}));

vi.mock('@components/app/split-layout/layout', () => ({
  useSplitLayout: () => ({ popoverSplit: vi.fn() }),
}));

vi.mock('@core/component/Toast/Toast', () => ({
  toast: { success: vi.fn(), failure: vi.fn() },
}));

vi.mock('@core/context/user', () => ({
  useUserId: () => () => 'macro|viewer@example.com',
}));

vi.mock('@core/user', () => ({
  useIsConnectedSecondaryInbox: () => () => false,
}));

vi.mock('@core/util/open-direct-message', () => ({
  useOpenDirectMessage: () => mocks.openDm,
}));

const CALL_AGENT = {
  id: 'macro|kira@call-agents.demo.invalid',
  displayName: 'Kira · KI',
  email: 'kira@call-agents.demo.invalid',
};
const PERSON: UserCardTarget = {
  id: 'macro|alex@example.com',
  displayName: 'Alex Berger',
  email: 'alex@example.com',
};

function cardOf(target: UserCardTarget): {
  actions: Accessor<UserCardAction[]>;
  dispose: () => void;
} {
  let actions!: Accessor<UserCardAction[]>;
  let dispose!: () => void;
  createRoot((done) => {
    dispose = done;
    actions = useUserCardActions(() => target);
  });
  return { actions, dispose };
}

function idsOf(target: UserCardTarget): string[] {
  const { actions, dispose } = cardOf(target);
  const ids = actions().map((action) => action.id);
  dispose();
  return ids;
}

const mouse = (shiftKey = false) =>
  ({
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
    shiftKey,
  }) as unknown as MouseEvent;

describe('the user card in a demo build', () => {
  beforeEach(() => {
    mocks.demo.on = true;
    mocks.useCallPerson.mockReturnValue(mocks.callPerson);
    setDemoCallableUsers([{ id: CALL_AGENT.id, name: 'Kira' }]);
  });

  afterEach(() => {
    mocks.demo.on = false;
    setDemoCallableUsers([]);
    mocks.callPerson.mockClear();
    mocks.openDm.mockClear();
    mocks.useCallPerson.mockReset();
  });

  it('offers Call right after DM for the call agent, and no Copy email', () => {
    const ids = idsOf({
      ...PERSON,
      id: CALL_AGENT.id,
      email: CALL_AGENT.email,
    });
    expect(ids).toContain('dm');
    expect(ids.indexOf('call')).toBe(ids.indexOf('dm') + 1);
    expect(ids).not.toContain('copy-email');
  });

  it('starts the call the way the DM button does; Shift opens a new split', () => {
    const { actions, dispose } = cardOf({
      ...PERSON,
      id: CALL_AGENT.id,
      email: CALL_AGENT.email,
    });
    const call = actions().find((action) => action.id === 'call');
    expect(call).toBeDefined();
    call!.onSelect(mouse(true));
    dispose();
    expect(mocks.callPerson).toHaveBeenCalledWith(CALL_AGENT.id, {
      preferNewSplit: true,
    });
  });

  it('keeps Copy email for anyone who is not the call agent, with no Call', () => {
    const ids = idsOf(PERSON);
    expect(ids).toContain('copy-email');
    expect(ids).not.toContain('call');
  });

  it('offers no Call for a deleted account', () => {
    const ids = idsOf({
      ...PERSON,
      id: CALL_AGENT.id,
      email: CALL_AGENT.email,
      isDeleted: true,
    });
    expect(ids).not.toContain('call');
  });
});

describe('the user card in a plain build', () => {
  beforeEach(() => {
    mocks.demo.on = false;
    setDemoCallableUsers([{ id: CALL_AGENT.id, name: 'Kira' }]);
  });

  afterEach(() => {
    setDemoCallableUsers([]);
    mocks.useCallPerson.mockReset();
  });

  it('is unchanged: no Call and Copy email, and the demo hook never runs', () => {
    const ids = idsOf({
      ...PERSON,
      id: CALL_AGENT.id,
      email: CALL_AGENT.email,
    });
    expect(ids).not.toContain('call');
    expect(ids).toContain('copy-email');
    expect(mocks.useCallPerson).not.toHaveBeenCalled();
  });
});
