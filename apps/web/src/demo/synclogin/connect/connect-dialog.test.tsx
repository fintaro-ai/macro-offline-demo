/**
 * Connecting SyncLogin by its domain, from the field to the row the
 * integrations list reads, answered by the demo's own `/connectors` route.
 *
 *   bunx vitest run --project demo src/demo/synclogin/connect
 */
import { queryClient } from '@app/lib/queries/client';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@solidjs/testing-library';
import { QueryClientProvider } from '@tanstack/solid-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('../../mode', async (original) => ({
  ...(await original<typeof import('../../mode')>()),
  DEMO_MODE: true,
}));
vi.mock('../../tools', async (original) => ({
  ...(await original<typeof import('../../tools')>()),
  DEMO_TOOLS: true,
}));

import '../../handlers/ai-agents-routines-search/cognition/connectors';
import { connectorsTable } from '../../handlers/ai-agents-routines-search/cognition/connectors';
import { DEMO_ORIGIN } from '../../mode';
import { handleDemoRequest } from '../../runtime/router';
import { seedWorld } from '../../seed';
import '../../seed/auth';
import { DEMO_TEAM } from '../../seed/world';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import { companyAt } from './company';
import { ConnectSyncLoginDialog } from './connect-dialog';

let store: DemoStore;
const requested: string[] = [];
const realFetch = globalThis.fetch;

beforeEach(async () => {
  store = new DemoStore('en');
  setDemoStore(store);
  await store.load({ locale: 'en', version: 1, seed: seedWorld, hooks: [] });
  requested.length = 0;
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    requested.push(request.url);
    return handleDemoRequest(request);
  };
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  globalThis.fetch = realFetch;
});

function openDialog() {
  const onConnected = vi.fn();
  const onOpenChange = vi.fn();
  render(() => (
    <QueryClientProvider client={queryClient}>
      <ConnectSyncLoginDialog
        open
        onOpenChange={onOpenChange}
        onConnected={onConnected}
      />
    </QueryClientProvider>
  ));
  const field = screen.getByLabelText(/SyncLogin domain/);
  const type = (value: string) => fireEvent.input(field, { target: { value } });
  const press = (name: string) =>
    fireEvent.click(screen.getByRole('button', { name }));
  return { onConnected, onOpenChange, type, press };
}

it('answers only for the demo team’s own .example domain', () => {
  expect(DEMO_TEAM.domain).toMatch(/\.example$/);
  expect(
    companyAt(` ${DEMO_TEAM.domain.toUpperCase()} `)._unsafeUnwrap()
  ).toEqual({
    name: `SyncLogin · ${DEMO_TEAM.shortName}`,
    signInHost: `login.${DEMO_TEAM.domain}`,
    serverUrl: `https://login.${DEMO_TEAM.domain}/agents`,
  });
  expect(companyAt('other.example')._unsafeUnwrapErr()).toBe('not-set-up');
  for (const input of ['', 'word', 'https://a.example/b', 'a b.example'])
    expect(companyAt(input)._unsafeUnwrapErr(), input).toBe('not-a-domain');
});

it('says why a domain does not work, without a preview', async () => {
  const { type, press } = openDialog();
  expect(screen.getByRole('button', { name: 'Check' })).toHaveProperty(
    'disabled',
    true
  );
  type('other.example');
  press('Check');
  expect((await screen.findByRole('alert')).textContent).toBe(
    'No SyncLogin was found at other.example.'
  );
  type('other');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Connect' })).toBeNull();
});

it('connects after the preview, and its row reads as connected', async () => {
  const { onConnected, onOpenChange, type, press } = openDialog();
  type(DEMO_TEAM.domain);
  press('Check');
  await screen.findByRole('button', { name: 'Connect' });
  const preview = document.querySelector('[data-synclogin-preview]');
  expect(preview?.textContent).toContain(`SyncLogin · ${DEMO_TEAM.shortName}`);
  expect(preview?.textContent).toContain(`login.${DEMO_TEAM.domain}`);
  expect(preview?.textContent).toContain('No agent may use this connection');
  expect(connectorsTable(store).count()).toBe(0);

  press('Connect');
  await waitFor(() => expect(onConnected).toHaveBeenCalledOnce());
  expect(onOpenChange).toHaveBeenCalledWith(false);
  expect(connectorsTable(store).list()).toMatchObject([
    { name: `SyncLogin · ${DEMO_TEAM.shortName}`, status: 'connected' },
  ]);
  expect(requested.every((url) => url.startsWith(DEMO_ORIGIN))).toBe(true);

  expect(companyAt(DEMO_TEAM.domain)._unsafeUnwrapErr()).toBe(
    'already-connected'
  );
});

it('forgets an answer the person no longer waits for', async () => {
  const { type, press } = openDialog();
  type(DEMO_TEAM.domain);
  press('Check');
  press('Cancel');
  await new Promise((resolve) => setTimeout(resolve, 800));
  expect(document.querySelector('[data-synclogin-preview]')).toBeNull();
});
