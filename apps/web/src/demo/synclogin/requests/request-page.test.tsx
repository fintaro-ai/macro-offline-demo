/**
 * One request's page: approving for a length of time, who decided and when,
 * the risk, and the block of the asking agent alone.
 *
 *   bunx vitest run --project demo src/demo/synclogin/requests/request-page.test.tsx
 */
import { cleanup, fireEvent, render, screen } from '@solidjs/testing-library';
import { ImperativeDialogHost } from '@ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../mode', async (original) => ({
  ...(await original<typeof import('../../mode')>()),
  DEMO_MODE: true,
}));
vi.mock('../../tools', async (original) => ({
  ...(await original<typeof import('../../tools')>()),
  DEMO_TOOLS: true,
}));

import {
  commsTables,
  viewerId,
} from '../../handlers/channels-calls-notifications/model';
import { seedWorld } from '../../seed';
import { activateWorldPackById, DEMO_PEOPLE } from '../../seed/world';
import { ALPENBLICK_PACK } from '../../seed/world/alpenblick';
import { KIRA_PACK } from '../../seed/world/kira';
import { setDemoStore } from '../../store/current';
import { DemoStore } from '../../store/store';
import { pauseAgents } from '../emergency';
import '../../seed/auth';
import '../../seed/channels-calls-notifications';
import { answerRequest, blockAgent, unblockAgent } from './live';
import { personName } from './parts';
import { RequestScreen } from './request-page';
import { addSampleApprovals } from './samples';

let store: DemoStore;

const requests = () => commsTables(store).agentApprovals.list(() => true);
const moveMeeting = () =>
  requests().find((row) => row.details.operationId.startsWith('calendar.'))!;
const button = (name: string) => screen.findByRole('button', { name });

async function openPage() {
  const { id } = moveMeeting();
  render(() => (
    <>
      <RequestScreen id={id} />
      <ImperativeDialogHost />
    </>
  ));
  await button('Approve');
}

async function load(packId: string) {
  activateWorldPackById(packId);
  store = new DemoStore('en');
  setDemoStore(store);
  await store.load({ locale: 'en', version: 1, seed: seedWorld, hooks: [] });
}

beforeEach(async () => {
  await load(ALPENBLICK_PACK.id);
  addSampleApprovals(store);
});
afterEach(() => {
  cleanup();
  for (const row of requests()) unblockAgent(row.agentUserId);
  pauseAgents(false);
});

describe('a request’s page', () => {
  it('rates changing an event as a medium risk', async () => {
    await openPage();
    expect(document.querySelector('[data-request-risk]')?.textContent).toBe(
      'Medium'
    );
  });

  it('approves for the length picked, with one button', async () => {
    await openPage();
    const length = screen.getByRole('button', { name: /How long/ });
    expect(length.textContent).toContain('1 hour');
    // Picking a length alone decides nothing.
    fireEvent.keyDown(length, { key: 'ArrowRight' });
    expect(length.textContent).toContain('2 hours');
    expect(moveMeeting().status).toBe('open');

    fireEvent.click(
      screen.getByRole('button', { name: 'Approve for this time' })
    );
    expect(moveMeeting()).toMatchObject({
      status: 'approved',
      windowMinutes: 120,
    });
    expect((await screen.findByRole('status')).textContent).toContain(
      'Approved until'
    );
  });

  it('says who decided and when, also after taking it back', async () => {
    await openPage();
    fireEvent.click(await button('Approve'));
    const outcome = () =>
      document.querySelector('[data-request-part="outcome"]')?.textContent;
    expect(outcome()).toContain('Approved once.');
    expect(outcome()).toContain(`Decision by ${DEMO_PEOPLE[0]!.name} on `);

    fireEvent.click(await button('Take approval back'));
    expect(outcome()).toContain('Taken back.');
    expect(outcome()).toContain('Decision by ');
  });

  it('blocks the asking agent alone', async () => {
    await openPage();
    const agentUserId = moveMeeting().agentUserId;
    const other = 'macro|another-agent@call-agents.demo.invalid';
    const [first] = requests().filter((row) => row.id !== moveMeeting().id);
    commsTables(store).agentApprovals.update(first!.id, { agentUserId: other });

    fireEvent.click(await button('Block Assistant · AI'));
    const confirm = await screen.findByRole('dialog');
    fireEvent.click(
      [...confirm.querySelectorAll('button')].find(
        (each) => each.textContent === 'Block Assistant · AI'
      )!
    );
    await button('Lift the block');
    expect(moveMeeting()).toMatchObject({ agentUserId, status: 'declined' });
    expect(commsTables(store).agentApprovals.get(first!.id)?.status).toBe(
      'open'
    );
  });

  it('gives a blocked agent no approval until the block is lifted', async () => {
    await openPage();
    pauseAgents(true);
    expect(await screen.findByText(/All agents are paused/)).toBeTruthy();
    pauseAgents(false);

    const { agentUserId, id } = moveMeeting();
    blockAgent(agentUserId);
    commsTables(store).agentApprovals.update(id, { status: 'open' });
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(answerRequest(id, 'approved')).toBe(false);
    unblockAgent(agentUserId);
    expect(answerRequest(id, 'approved')).toBe(true);
  });
});

describe('names on the page', () => {
  it('uses first names in a brand’s own team', async () => {
    const viewer = () => DEMO_PEOPLE[0]!;
    expect(personName(viewerId(store))).toBe(viewer().name);
    await load(KIRA_PACK.id);
    expect(personName(viewerId(store))).toBe(viewer().firstName);
    expect(viewer().name).not.toBe(viewer().firstName);
  });
});
