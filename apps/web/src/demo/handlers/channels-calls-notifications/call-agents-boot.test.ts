/**
 * Which call agent a page boots with, and whether the demo's entry points can
 * call it. The load hook sets the callable account on every world load, from
 * the same account the backend syncs; these tests pin that link, which the
 * user card and Cmd+K rely on.
 *
 *   bunx vitest run --project demo src/demo/handlers/channels-calls-notifications/call-agents-boot.test.ts
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const boot = vi.hoisted(() => ({
  tools: true,
  kit: undefined as string | undefined,
}));

vi.mock('../../tools', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../tools')>()),
  get DEMO_TOOLS() {
    return boot.tools;
  },
}));

vi.mock('../../agent/persona/current', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../agent/persona/current')>()),
  bootKitId: () => boot.kit,
}));

import { housePersonaForKit, personaForKit } from '../../agent/persona/persona';
import { seedWorld } from '../../seed';
import { demoCallableUser, demoCallableUsers } from '../../settings/access';
import { setDemoStore } from '../../store/current';
import { loadHooks } from '../../store/hooks';
import { DemoStore } from '../../store/store';
import '../../seed/auth';
import '../../seed/channels-calls-notifications';
import { callAgentUserId } from './call-agents';
import './index';

async function bootWorld(): Promise<DemoStore> {
  const store = new DemoStore('de');
  setDemoStore(store);
  await store.load({
    locale: 'de',
    version: 41_208,
    seed: seedWorld,
    hooks: loadHooks(),
  });
  return store;
}

describe('the callable call agent of a page', () => {
  beforeEach(() => {
    boot.tools = true;
    boot.kit = undefined;
  });

  it("is the live agent's account when calls are offered", async () => {
    const persona = personaForKit(undefined);
    await bootWorld();
    expect(demoCallableUsers()).toEqual([
      { id: callAgentUserId(persona.id), name: persona.name },
    ]);
    expect(demoCallableUser(callAgentUserId(persona.id))).toBe(true);
  });

  it('is the house AI of a branded page without the demo tools', async () => {
    boot.tools = false;
    boot.kit = 'kira';
    const house = housePersonaForKit('kira');
    expect(house).toBeDefined();
    await bootWorld();
    expect(demoCallableUser(callAgentUserId(house!.id))).toBe(true);
    expect(demoCallableUsers()).toHaveLength(1);
  });

  it('is nobody on a plain page', async () => {
    boot.tools = false;
    boot.kit = undefined;
    await bootWorld();
    expect(demoCallableUsers()).toEqual([]);
    expect(demoCallableUser(callAgentUserId(personaForKit(undefined).id))).toBe(
      false
    );
  });
});
