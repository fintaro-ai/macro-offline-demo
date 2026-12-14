import { createEffect, createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const notices = vi.hoisted(() => ({
  connected: vi.fn(),
  note: vi.fn(),
  ended: vi.fn(),
  linkError: vi.fn(),
  hostGone: vi.fn(),
}));
vi.mock('./notices', () => ({ notices }));

const spans = vi.hoisted(
  () => [] as { name: string; attrs: Record<string, unknown> }[]
);
vi.mock('@app/observability/flow', () => ({
  beginInteraction: (
    name: string,
    options?: { attributes?: Record<string, unknown> }
  ) => {
    const attrs: Record<string, unknown> = { ...options?.attributes };
    spans.push({ name, attrs });
    return {
      span: { setAttr: (key: string, value: unknown) => (attrs[key] = value) },
      hold: () => () => undefined,
      end: () => undefined,
    };
  },
}));

import {
  createLiveTogether,
  insertedMoreThanTyping,
  LIVE_REASONS,
  looksLikeCode,
  type MacroLiveApi,
  NOTE_LIMIT,
  NOTES_KEPT,
  reasonKey,
  routeLabel,
} from './bridge';
import { fakeTransport } from './fake-live';

function setup(boot: MacroLiveApi['boot'] = null) {
  const transport = fakeTransport(boot);
  let dispose = () => undefined as void;
  const live = createRoot((d) => {
    dispose = d;
    return createLiveTogether(() => transport.api);
  });
  live.connect();
  return { live, ...transport, dispose };
}

beforeEach(() => {
  vi.useFakeTimers();
  spans.length = 0;
  for (const fn of Object.values(notices)) fn.mockClear();
});
afterEach(() => vi.useRealTimers());

describe('createLiveTogether', () => {
  it('opens the scanned invite without connecting', () => {
    const { live, api } = setup({ kind: 'offer' });
    expect(live.state.dialogOpen).toBe(true);
    expect(live.state.screen).toBe('scan');
    expect(api.answer).not.toHaveBeenCalled();
  });

  it('goes from start to a direct invite and connects on a reply', async () => {
    const { live, emit } = setup();
    live.openDialog();
    await live.start();
    expect(live.state.screen).toBe('invite');
    expect(live.state.code).toBe('ML2.oa~invite-code-for-tests');
    emit({
      state: 'waiting',
      role: 'a',
      route: 'direct',
      network: 'direct',
      expiresAt: Date.now() + 180_000,
    });
    await live.accept('ML2.aa~reply-code-for-tests');
    emit({ state: 'connected', role: 'a', route: 'direct', network: 'direct' });
    expect(live.state.dialogOpen).toBe(false);
    expect(notices.connected).toHaveBeenCalledWith('Device B');
    const invite = spans.find((span) => span.name === 'demo.live.invite');
    expect(invite?.attrs).toMatchObject({
      route: 'direct',
      role: 'a',
      code_len: 28,
    });
    expect(JSON.stringify(spans)).not.toContain('invite-code-for-tests');
  });

  it('starts every invite with an empty reply, and connects on a paste over an earlier one', async () => {
    const { live, api, emit } = setup();
    live.openDialog();
    await live.start();
    emit({ state: 'waiting', role: 'a', route: 'direct', network: 'direct' });
    live.setReply('ML2.aa~reply-code-for-tests');
    expect(api.accept).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(0);
    emit({ state: 'connected', role: 'a', route: 'direct', network: 'direct' });
    emit({ state: 'ended', role: 'a', route: 'direct', reason: 'peer-left' });
    expect(live.state.replyText).toBe('');
    // A reply left in the field (an invite cancelled before connecting) never
    // reaches the next invite.
    live.openDialog('start');
    await live.start();
    live.setReply('ML2.aa~reply-code-for-tests');
    await vi.advanceTimersByTimeAsync(0);
    await live.start();
    expect(live.state.replyText).toBe('');
    live.setReply('ML2.aa~reply-code-for-tests');
    await vi.advanceTimersByTimeAsync(0);
    // A new reply of the same length pasted over it still connects.
    live.setReply('ML2.aa~other-reply-for-test');
    expect(api.accept).toHaveBeenLastCalledWith('ML2.aa~other-reply-for-test');
    expect(api.accept).toHaveBeenCalledTimes(4);
  });

  it('shows a transport error inline on the screen that caused it', async () => {
    const { live } = setup();
    live.openDialog('join');
    expect(live.state.screen).toBe('paste');
    await live.join('ML2.aa~not-an-invite');
    expect(live.state.inlineError).toBe('not-invite');
    expect(live.state.screen).toBe('paste');
  });

  it('keeps notes, counts unread while the controls are closed, and clears on end', () => {
    const { live, emit, receive, sent } = setup();
    emit({ state: 'connected', role: 'b', route: 'direct', network: 'direct' });
    receive({ type: 'note', text: 'Hallo' });
    expect(live.state.unread).toBe(1);
    expect(notices.note).toHaveBeenCalledWith(
      'Device A',
      'Hallo',
      expect.any(Function)
    );
    live.openControls(true);
    expect(live.state.unread).toBe(0);
    expect(live.state.noteFocus).toBe(true);
    expect(live.claimNoteFocus()).toBe(true);
    expect(live.claimNoteFocus()).toBe(false);
    // An overlay claims it from its focus scope's effect: the claim must not
    // make that effect run again (it would hand focus back to the trigger).
    let runs = 0;
    const dispose = createRoot((done) => {
      createEffect(() => {
        runs += 1;
        live.claimNoteFocus();
      });
      return done;
    });
    live.openControls(true);
    expect(runs).toBe(1);
    expect(live.state.noteFocus).toBe(true);
    dispose();
    expect(live.sendNote(`  ${'x'.repeat(NOTE_LIMIT + 20)}  `)).toBe(true);
    expect(sent.at(-1)).toEqual({ type: 'note', text: 'x'.repeat(NOTE_LIMIT) });
    for (let i = 0; i < NOTES_KEPT + 5; i++)
      receive({ type: 'note', text: `n${i}` });
    expect(live.state.notes).toHaveLength(NOTES_KEPT);

    emit({
      state: 'ended',
      role: 'b',
      route: 'direct',
      network: 'direct',
      reason: 'peer-left',
    });
    expect(live.state.notes).toHaveLength(0);
    expect(live.state.lingering).toBe(true);
    expect(notices.ended).toHaveBeenCalledWith(
      'peer-left',
      expect.objectContaining({ device: 'Device A', route: 'direct' })
    );
    const session = spans.find((span) => span.name === 'demo.live.session');
    expect(session?.attrs).toMatchObject({
      reason: 'peer-left',
      notes_sent: 1,
    });
    vi.advanceTimersByTime(6000);
    expect(live.state.lingering).toBe(false);
  });

  it('sends pointer points only while the switch is on, and clears on off', () => {
    const { live, emit, sent } = setup();
    emit({ state: 'connected', role: 'a', route: 'host', network: 'wlan' });
    live.sendPoint(0.5, 0.5);
    expect(sent).toHaveLength(0);
    live.setPointer(true);
    live.sendPoint(0.25, 0.75);
    live.setPointer(false);
    expect(sent).toEqual([
      { type: 'point', x: 0.25, y: 0.75 },
      { type: 'clear' },
    ]);
  });

  it('opens the host invite for a waiting host and reports link errors as toasts', () => {
    const { live, emit } = setup({ kind: 'host' });
    emit({ state: 'connecting', role: 'a', route: 'host' });
    expect(live.state.dialogOpen).toBe(false);
    emit({
      state: 'waiting',
      role: 'a',
      route: 'host',
      network: 'wlan',
      invite: 'http://192.168.1.20:8080/?demo-connect=join#pair=guest',
    });
    expect(live.state.screen).toBe('host');
    expect(live.state.dialogOpen).toBe(true);
    emit({
      state: 'error',
      role: 'a',
      route: 'host',
      network: 'wlan',
      reason: 'in-use',
    });
    expect(live.state.dialogOpen).toBe(false);
    expect(notices.linkError).toHaveBeenCalledWith('in-use', 'Device B');
  });

  it('never opens S5 for a link the host refuses at once', () => {
    const { live, emit } = setup({ kind: 'host' });
    emit({ state: 'connecting', role: 'a', route: 'host' });
    emit({ state: 'error', role: 'a', route: 'host', reason: 'in-use' });
    expect(live.state.dialogOpen).toBe(false);
    expect(notices.linkError).toHaveBeenCalledWith('in-use', 'Device B');
  });

  it('says Connected only once the app shows, and not after an end', () => {
    const shell = document.createElement('div');
    shell.id = 'boot-shell';
    document.body.append(shell);
    const { emit } = setup({ kind: 'join' });
    emit({ state: 'connected', role: 'b', route: 'host', network: 'wlan' });
    expect(notices.connected).not.toHaveBeenCalled();
    shell.dataset.leaving = '';
    // MutationObserver callbacks run as microtasks.
    return Promise.resolve().then(() => {
      expect(notices.connected).toHaveBeenCalledWith('Device A');
      shell.remove();
    });
  });

  it('drops the Connected notice when the session ends while the app boots', async () => {
    const shell = document.createElement('div');
    shell.id = 'boot-shell';
    document.body.append(shell);
    const { emit } = setup({ kind: 'join' });
    emit({ state: 'connected', role: 'b', route: 'host', network: 'wlan' });
    emit({ state: 'ended', role: 'b', route: 'host', reason: 'peer-left' });
    shell.remove();
    await Promise.resolve();
    expect(notices.connected).not.toHaveBeenCalled();
  });
});

describe('routeLabel', () => {
  it('names the direct route only for a direct session', () => {
    expect(routeLabel({ route: 'direct', network: 'direct' })).toBe(
      'directly on the local network'
    );
    expect(routeLabel({ route: 'host', network: 'local' })).toBe(
      'on this computer (test)'
    );
    // A host link before the host's first answer: no network to name yet.
    expect(routeLabel({ route: 'host', network: null })).toBeNull();
  });
});

describe('reason codes and codes', () => {
  it('maps every reason to its own message', () => {
    const keys = LIVE_REASONS.map(reasonKey);
    expect(new Set(keys).size).toBe(LIVE_REASONS.length);
  });

  it('tells a paste from typing, whatever the lengths', () => {
    expect(insertedMoreThanTyping('', 'ML2.aa~reply')).toBe(true);
    expect(insertedMoreThanTyping('ML2.aa~abc', 'ML2.aa~xyz')).toBe(true);
    expect(insertedMoreThanTyping('ML2.aa~ab', 'ML2.aa~abc')).toBe(false);
    expect(insertedMoreThanTyping('ML2.aa~abc', 'ML2.aa~ab')).toBe(false);
    expect(insertedMoreThanTyping('ML2.aa~abc', 'ML2.aa~abd')).toBe(false);
    expect(insertedMoreThanTyping('aaaa', 'aaaaa')).toBe(false);
  });

  it('recognises codes and whole invite links', () => {
    expect(looksLikeCode('ML2.oa~abcdefghijklmnopqrstuv')).toBe(true);
    expect(
      looksLikeCode(
        'http://x/?demo-connect=join#offer=ML2.oa~abcdefghijklmnopqrstuv'
      )
    ).toBe(true);
    expect(looksLikeCode('hello')).toBe(false);
  });
});
