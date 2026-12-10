/**
 * The channel adapter against a real demo store and a stand-in message box (a
 * Lexical editor on a plain element): the scene's private channel holds the
 * colleague's request and nothing else, a second run takes out what the
 * visitor sent, the agent's text lands in the box and nowhere else, and
 * nothing is posted.
 */
import { createEditor, type LexicalEditor } from 'lexical';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { subscribeTopic } from '../../../../graphql/pubsub';
import { commsTables } from '../../../../handlers/channels-calls-notifications/model';
import { DEMO_PEOPLE } from '../../../../seed/world';
import { ids } from '../../../../store/ids';
import type { AgentSpec, LiveFileRef } from '../../../types';
import {
  CHANNEL_MESSAGE_TARGET,
  channelRequestId,
  createChannelAdapter,
  ensureChannel,
  expandCollapsedComposer,
  findChannelComposer,
} from './channel';
import { composerText } from './lexical-compose';
import {
  freshWorld,
  loadWorldCode,
  type TestWorld,
  WORLD_LOAD_TIMEOUT_MS,
} from './test-world';

const FILE: LiveFileRef = {
  id: ids.uuid('live-edit:test-channel'),
  fileType: 'channel',
  name: { de: 'testkanal', en: 'test-channel' },
  seed: { de: 'Bitte schreib das Update.', en: 'Please write the update.' },
  created: true,
  route: () => `/channels/${FILE.id}`,
};
const NOOR: AgentSpec = {
  id: 'noor',
  name: 'Noor',
  color: 'rose',
  role: 'writer',
};

let world: TestWorld;
let root: HTMLElement;
let editor: LexicalEditor;

// The world's seeds and a fresh store are slow on a busy machine.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

beforeAll(loadWorldCode, WORLD_LOAD_TIMEOUT_MS);

beforeEach(async () => {
  world = await freshWorld('en');
  root = document.createElement('div');
  editor = createEditor({
    onError: (error) => {
      throw error;
    },
  });
  editor.setRootElement(root);
  (root as unknown as { __lexicalEditor: LexicalEditor }).__lexicalEditor =
    editor;
});

function adapter() {
  return createChannelAdapter({
    store: () => world.store,
    findComposer: () => root,
  });
}

const messagesOf = () =>
  commsTables(world.store).messages.list(
    (row) => row.parentId === FILE.id && !row.deletedAt
  );

describe('ensureChannel', () => {
  it('makes a private channel with the viewer and colleagues, and the request', () => {
    const channel = ensureChannel(world.store, FILE, 'en');
    expect(channel.name).toBe('test-channel');
    expect(channel.channelType).toBe('private');
    const request = messagesOf();
    expect(request).toHaveLength(1);
    expect(request[0]?.id).toBe(channelRequestId(FILE.id));
    expect(request[0]?.content).toBe('Please write the update.');
    expect(request[0]?.senderId).not.toBe(world.store.session.userId);
    expect(DEMO_PEOPLE.map((p) => p.userId)).toContain(request[0]?.senderId);
  });

  it('is idempotent', () => {
    ensureChannel(world.store, FILE, 'en');
    ensureChannel(world.store, FILE, 'en');
    expect(messagesOf()).toHaveLength(1);
    expect(
      commsTables(world.store).channels.list((row) => row.id === FILE.id)
    ).toHaveLength(1);
  });

  it('takes out what the visitor sent in an earlier run', () => {
    ensureChannel(world.store, FILE, 'en');
    commsTables(world.store).messages.insert({
      ...(messagesOf()[0] as NonNullable<ReturnType<typeof messagesOf>[0]>),
      id: ids.fresh(),
      content: 'sent by hand',
      senderId: world.store.session.userId as string,
    });
    expect(messagesOf()).toHaveLength(2);
    ensureChannel(world.store, FILE, 'en');
    expect(messagesOf().map((row) => row.content)).toEqual([
      'Please write the update.',
    ]);
  });

  it('writes the request in the other language and brings back a deleted channel', () => {
    ensureChannel(world.store, FILE, 'en');
    commsTables(world.store).channels.update(FILE.id, {
      deletedAt: new Date().toISOString(),
    });
    ensureChannel(world.store, FILE, 'de');
    const channel = commsTables(world.store).channels.get(FILE.id);
    expect(channel?.deletedAt).toBeNull();
    expect(channel?.name).toBe('testkanal');
    expect(messagesOf()[0]?.content).toBe('Bitte schreib das Update.');
  });
});

describe('apply', () => {
  it('types into the box, trims, and posts nothing', async () => {
    const channel = adapter();
    await channel.prepare(FILE, world.env);
    await channel.apply(
      {
        kind: 'insert',
        target: CHANNEL_MESSAGE_TARGET,
        text: 'Hi all,\n\nNews',
      },
      NOOR,
      world.env
    );
    await channel.apply(
      { kind: 'delete', target: CHANNEL_MESSAGE_TARGET, count: 2 },
      NOOR,
      world.env
    );
    expect(composerText(editor)).toBe('Hi all,\n\nNe');
    expect(messagesOf()).toHaveLength(1);
    expect(world.overlay.list().map((entry) => entry.agentId)).toEqual([
      'noor',
    ]);
    channel.finish(FILE, world.env);
    expect(world.overlay.list()).toHaveLength(0);
  });

  it('does nothing when the box is gone, and rejects an unknown op', async () => {
    const gone = createChannelAdapter({
      store: () => world.store,
      findComposer: () => undefined,
    });
    await gone.prepare(FILE, world.env);
    await expect(
      gone.apply(
        { kind: 'insert', target: CHANNEL_MESSAGE_TARGET, text: 'x' },
        NOOR,
        world.env
      )
    ).resolves.toBeUndefined();
    await expect(
      adapter().apply({ kind: 'nope' }, NOOR, world.env)
    ).rejects.toThrow(/unknown op/);
  });

  it('empties the box on reset', async () => {
    const channel = adapter();
    await channel.prepare(FILE, world.env);
    await channel.apply(
      { kind: 'insert', target: CHANNEL_MESSAGE_TARGET, text: 'draft' },
      NOOR,
      world.env
    );
    await channel.reset(FILE, world.env);
    expect(composerText(editor)).toBe('');
  });
});

describe('findChannelComposer', () => {
  it('prefers the box named for sharing, else the lowest editor', () => {
    const named = document.createElement('div');
    named.setAttribute('aria-label', 'Type @ to share with the channel');
    const other = document.createElement('div');
    expect(findChannelComposer(() => [other, named])).toBe(named);
    other.getBoundingClientRect = () => ({ top: 10 }) as DOMRect;
    const low = document.createElement('div');
    low.getBoundingClientRect = () => ({ top: 500 }) as DOMRect;
    expect(findChannelComposer(() => [other, low])).toBe(low);
    expect(findChannelComposer(() => [])).toBeUndefined();
  });
});

describe('the phone pill', () => {
  const boxOf = (width: number, height: number) => () =>
    ({ width, height, top: 0, left: 0 }) as DOMRect;

  it('opens a box that rests as a pill, once, and leaves a shown box alone', () => {
    const host = document.createElement('div');
    const pill = document.createElement('button');
    pill.setAttribute('data-collapsed-input-preview', '');
    pill.getBoundingClientRect = boxOf(300, 32);
    const surface = document.createElement('div');
    const box = document.createElement('div');
    box.getBoundingClientRect = boxOf(0, 0);
    surface.append(box);
    host.append(pill, surface);
    const onClick = vi.fn();
    pill.addEventListener('click', onClick);

    expect(expandCollapsedComposer(box)).toBe(true);
    expect(onClick).toHaveBeenCalledOnce();

    // The box is shown now: nothing to open.
    box.getBoundingClientRect = boxOf(300, 120);
    expect(expandCollapsedComposer(box)).toBe(false);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('does not click a pill that is not on screen', () => {
    const host = document.createElement('div');
    const pill = document.createElement('button');
    pill.setAttribute('data-collapsed-input-preview', '');
    pill.getBoundingClientRect = boxOf(0, 0);
    const box = document.createElement('div');
    box.getBoundingClientRect = boxOf(0, 0);
    host.append(pill, box);
    const onClick = vi.fn();
    pill.addEventListener('click', onClick);
    expect(expandCollapsedComposer(box)).toBe(false);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('opens the box before each write of the agent', async () => {
    const expand = vi.fn(() => false);
    const channel = createChannelAdapter({
      store: () => world.store,
      findComposer: () => root,
      expand,
    });
    await channel.prepare(FILE, world.env);
    await channel.apply(
      { kind: 'insert', target: CHANNEL_MESSAGE_TARGET, text: 'Hi' },
      NOOR,
      world.env
    );
    expect(expand).toHaveBeenCalledWith(root);
    expect(composerText(editor)).toBe('Hi');
  });
});

describe('the channel directory', () => {
  it('is told about the channel as a soup update, so headers and lists name it', async () => {
    const received: unknown[] = [];
    const stream = subscribeTopic('soupUpdates', {});
    const next = stream.next();
    ensureChannel(world.store, FILE, 'en');
    const event = await next;
    received.push(event.value);
    await stream.return?.();
    const patches = (
      received[0] as { soupUpdates: { item?: { id: string } }[] }
    ).soupUpdates;
    expect(patches.map((patch) => patch.item?.id)).toContain(FILE.id);
  });
});
