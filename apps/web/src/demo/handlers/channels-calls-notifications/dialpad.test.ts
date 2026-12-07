/**
 * Dialpad call sync offline: the seeded line, connect through the simulated
 * consent page (its answer in localStorage), the backfill import, cancel and
 * disconnect; the imported calls as Dialpad calls; WhatsApp call lines.
 *
 *   bunx vitest run --project demo src/demo/handlers/channels-calls-notifications/dialpad.test.ts
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleDemoRequest } from '../../runtime/router';
import { seedWorld } from '../../seed';
import '../../seed/auth';
import '../../seed/channels-calls-notifications';
import {
  DIALPAD_DEMO_LINE,
  dialpadCallId,
} from '../../seed/channels-calls-notifications/dialpad';
import { setDemoStore } from '../../store/current';
import { ids } from '../../store/ids';
import { DemoStore } from '../../store/store';
import {
  DIALPAD_CONSENT_KEY_PREFIX,
  dialpadSync,
  importLiveDialpadCall,
} from './dialpad';
import './index';
import { COMMS_KV, commsTables } from './model';

const soup = vi.hoisted(() => ({ invalidateAllSoup: vi.fn() }));
vi.mock('@queries/soup/normalized-cache', () => soup);

const store = new DemoStore('de');

beforeAll(async () => {
  setDemoStore(store);
  await store.load({ locale: 'de', version: 9013, seed: seedWorld, hooks: [] });
});

const request = (method: string, path: string, body?: unknown) =>
  handleDemoRequest(
    new Request(`https://demo.invalid${path}`, {
      method,
      ...(body === undefined
        ? {}
        : {
            body: JSON.stringify(body),
            headers: { 'content-type': 'application/json' },
          }),
    })
  );

const CONNECTION = '/cognition/integrations/dialpad/connection';

async function connection() {
  const response = await request('GET', CONNECTION);
  expect(response.status).toBe(200);
  return (await response.json()) as {
    state: string;
    issue: unknown;
    lastSyncedAt: string | null;
  };
}

/** Starts a connect and returns the enrollment the consent page answers. */
async function startConnect(backfill: string): Promise<string> {
  const response = await request('POST', CONNECTION, { backfill });
  expect(response.status).toBe(200);
  const { connectUrl } = (await response.json()) as { connectUrl: string };
  // The simulated consent page, never Dialpad's own.
  expect(connectUrl).toContain('#/demo-sign-in?connect=dialpad&enrollment=');
  const enrollment = new URLSearchParams(connectUrl.split('?')[1]).get(
    'enrollment'
  );
  expect(enrollment).toBeTruthy();
  expect((await connection()).state).toBe('connecting');
  return enrollment ?? '';
}

const complete = async () =>
  (await (await request('POST', `${CONNECTION}/complete`)).json()) as {
    state: string;
  };

const dialpadCallIds = () =>
  commsTables(store)
    .calls.list((call) => call.provider === 'dialpad')
    .map((call) => call.id);

describe('the seeded line', () => {
  it('is connected with the calls since it was connected', async () => {
    const state = await connection();
    expect(state.state).toBe('connected');
    expect(state.issue).toBeNull();
    expect(state.lastSyncedAt).toBeTruthy();
    expect(dialpadSync(store).line).toBe(DIALPAD_DEMO_LINE);
    const seeded = dialpadCallIds();
    expect(seeded).toHaveLength(3);
    expect(seeded).toContain(dialpadCallId(ids, 'steinbauer-filialen'));
    expect(seeded).not.toContain(dialpadCallId(ids, 'kaltenbach-lieferung'));
  });

  it('serves imported calls as Dialpad calls with the caller as a guest', async () => {
    const id = dialpadCallId(ids, 'steinbauer-filialen');
    const response = await request('GET', `/dss/call/record/${id}`);
    expect(response.status).toBe(200);
    const record = (await response.json()) as {
      source: { provider: string };
    };
    expect(record.source.provider).toBe('dialpad');
    const row = commsTables(store).calls.get(id);
    expect(row?.channelId).toBeNull();
    expect(row?.shareWithTeam).toBe(false);
    expect(row?.guests[0]?.phone).toBe('+43 664 555 7712');
    expect(row?.transcript.length).toBeGreaterThan(0);
    expect(row?.summary).toContain('### Aufgaben');
  });
});

describe('connecting', () => {
  beforeEach(() => {
    localStorage.clear();
    soup.invalidateAllSoup.mockClear();
  });

  it('stays connecting until the consent page answers', async () => {
    await request('DELETE', CONNECTION);
    await startConnect('none');
    expect((await complete()).state).toBe('connecting');
  });

  it('connects the chosen line and imports the backfill once allowed', async () => {
    await request('DELETE', CONNECTION);
    // Disconnecting keeps the imported calls.
    expect(dialpadCallIds()).toHaveLength(3);
    const enrollment = await startConnect('week');
    localStorage.setItem(
      DIALPAD_CONSENT_KEY_PREFIX + enrollment,
      'allowed:+43 1 555 0100'
    );
    expect((await complete()).state).toBe('connected');
    expect(dialpadSync(store).line).toBe('+43 1 555 0100');
    // The answer is used up.
    expect(
      localStorage.getItem(DIALPAD_CONSENT_KEY_PREFIX + enrollment)
    ).toBeNull();
    // A week back reaches the call five days ago, not the one twelve days ago.
    const imported = dialpadCallIds();
    expect(imported).toContain(dialpadCallId(ids, 'kaltenbach-lieferung'));
    expect(imported).not.toContain(dialpadCallId(ids, 'petersen-angebot'));
    expect(imported).toHaveLength(4);
    // Cached Calls lists read again, so the backfilled call shows at once.
    await vi.waitFor(() =>
      expect(soup.invalidateAllSoup).toHaveBeenCalledTimes(1)
    );
  });

  it('is not connected after the visitor cancels', async () => {
    await request('DELETE', CONNECTION);
    const enrollment = await startConnect('month');
    localStorage.setItem(DIALPAD_CONSENT_KEY_PREFIX + enrollment, 'cancelled');
    expect((await complete()).state).toBe('not_connected');
    expect(store.kv.get(COMMS_KV.dialpad)).toMatchObject({
      state: 'not_connected',
    });
    expect(dialpadCallIds()).toHaveLength(4);
    // Nothing imported, nothing to refresh.
    expect(soup.invalidateAllSoup).not.toHaveBeenCalled();
  });
});

describe('a new phone call', () => {
  it('is imported only while the line is connected', async () => {
    await request('DELETE', CONNECTION);
    expect(importLiveDialpadCall(store)).toBeUndefined();
    const enrollment = await startConnect('none');
    localStorage.setItem(
      DIALPAD_CONSENT_KEY_PREFIX + enrollment,
      `allowed:${DIALPAD_DEMO_LINE}`
    );
    await complete();
    const before = dialpadCallIds().length;
    const call = importLiveDialpadCall(store);
    expect(call?.provider).toBe('dialpad');
    expect(call?.endedAt).toBeTruthy();
    expect(dialpadCallIds()).toHaveLength(before + 1);
    // Each import is a call of its own.
    expect(importLiveDialpadCall(store)?.id).not.toBe(call?.id);
  });
});

describe('WhatsApp call lines', () => {
  it('serve a call as the original system call line', async () => {
    const row = commsTables(store).externalMessages.list(
      (message) => message.kind === 'call'
    )[0];
    expect(row).toBeDefined();
    const response = await request(
      'GET',
      `/dss/external-chats/${row?.chatId}/messages?limit=200`
    );
    expect(response.status).toBe(200);
    const { messages } = (await response.json()) as {
      messages: { id: string; kind: string; body: string; rich: unknown }[];
    };
    const line = messages.find((message) => message.id === row?.id);
    expect(line?.kind).toBe('system');
    expect(line?.body).toBe('');
    expect(line?.rich).toEqual({
      type: 'system',
      action: 'call',
      participants: [],
      call: row?.call,
    });
  });
});
