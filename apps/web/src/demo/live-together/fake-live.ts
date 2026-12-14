/** A stand-in for `window.MacroLive` (client.js) that tests drive by hand. */
import { vi } from 'vitest';
import type { LiveEvent, LiveStatus, MacroLiveApi } from './bridge';

const IDLE: LiveStatus = {
  state: 'offline',
  role: null,
  route: null,
  network: null,
  invite: null,
  expiresAt: null,
  reason: null,
};

export function fakeTransport(boot: MacroLiveApi['boot'] = null) {
  let handlers:
    | { status: (s: LiveStatus) => void; receive: (e: LiveEvent) => void }
    | undefined;
  const sent: LiveEvent[] = [];
  let status = IDLE;
  const api: MacroLiveApi = {
    boot,
    mount: (next) => {
      handlers = next;
    },
    offer: vi.fn(async () => 'ML2.oa~invite-code-for-tests'),
    answer: vi.fn(async (code?: string) => {
      if (code === 'ML2.aa~not-an-invite')
        throw Object.assign(new Error(), { code: 'not-invite' });
      return 'ML2.aa~reply-code-for-tests';
    }),
    accept: vi.fn(async (code: string) => {
      if (code === 'ML2.aaOld1~reply-to-an-older-invite')
        throw Object.assign(new Error(), { code: 'stale-reply' });
      if (code === 'ML2.xxxxxxxxxxxxxxxxxxxxxxxx')
        throw Object.assign(new Error(), { code: 'bad-code' });
    }),
    send: vi.fn((event: LiveEvent) => {
      if (status.state !== 'connected') return false;
      sent.push(event);
      return true;
    }),
    close: vi.fn(() => emit({ ...IDLE })),
    status: () => status,
  };
  const emit = (next: Partial<LiveStatus>) => {
    status = { ...IDLE, ...next };
    handlers?.status(status);
  };
  const receive = (event: LiveEvent) => handlers?.receive(event);
  return { api, emit, receive, sent };
}

/** A live session over the fake transport, mounted like the page's. */
export async function liveOverFake(boot: MacroLiveApi['boot'] = null) {
  const { createRoot } = await import('solid-js');
  const { createLiveTogether } = await import('./bridge');
  const transport = fakeTransport(boot);
  const live = createRoot(() => createLiveTogether(() => transport.api));
  live.connect();
  return { live, ...transport };
}
