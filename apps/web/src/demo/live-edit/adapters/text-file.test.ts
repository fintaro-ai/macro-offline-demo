/**
 * The text-file adapter over stand-in dependencies (no page, no store): ops
 * become frames for the open Code block, panels and previews are shown at
 * their step, a visitor's edit is adopted instead of undone, a second run
 * starts from the seed, and the composite code adapter sends the documentation
 * agent's ops to the notes adapter and the rest to the code adapter. Also the
 * bridge between adapter and block.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearLiveCode,
  type LiveCodeFrame,
  liveCodeFrame,
  liveCodeSurfaceMounted,
  onVisitorCode,
  publishLiveCode,
  reportVisitorCode,
  resetLiveCodeBridge,
  subscribeLiveCode,
} from '../code-bridge';
import { createOverlayStore } from '../overlay';
import {
  CODE_PARALLEL_DOCS_FILE,
  CODE_PARALLEL_FILE_ID,
} from '../scenes/code/ids';
import type {
  AdapterEnv,
  AgentSpec,
  EditOp,
  EditorAdapter,
  LiveFileRef,
} from '../types';
import { createCodeDocsAdapter } from './code-docs';
import {
  createTextFileAdapter,
  panelAfter,
  type TextFileDeps,
} from './text-file';

const FILE: LiveFileRef = {
  id: 'file-1',
  fileType: 'html',
  name: { de: 'Seite', en: 'Page' },
  created: true,
  seed: { de: '<p>Anfang</p>\n', en: '<p>Start</p>\n' },
  route: () => '/code/file-1',
};
const MARA: AgentSpec = {
  id: 'mara',
  name: 'Mara',
  color: 'blue',
  role: 'coder',
};

function fakeDeps() {
  const log = {
    frames: [] as LiveCodeFrame[],
    cleared: 0,
    written: [] as string[],
    ensured: [] as string[],
    routes: [] as string[],
  };
  const deps: TextFileDeps = {
    port: { ready: () => true, rects: () => [], reveal: () => undefined },
    publish: (id, frame) => {
      log.frames.push(frame);
      publishLiveCode(id, frame);
    },
    clear: (id) => {
      log.cleared += 1;
      clearLiveCode(id);
    },
    onVisitor: onVisitorCode,
    surfaceMounted: () => true,
    ensureFile: (_file, _name, seed) => {
      log.ensured.push(seed);
      return Promise.resolve();
    },
    writeText: (_file, text) => {
      log.written.push(text);
      return Promise.resolve();
    },
    showRoute: (route) => log.routes.push(route),
    waitFor: async (ready) => ready() as never,
  };
  return { deps, log };
}

function env(touch = false): AdapterEnv {
  return {
    locale: 'en',
    touch,
    signal: new AbortController().signal,
    overlay: createOverlayStore().overlay,
  };
}

const typed = (text: string): EditOp => ({
  kind: 'insert',
  target: 'main',
  text,
});

beforeEach(() => resetLiveCodeBridge());

describe('code bridge', () => {
  it('replays the current frame to a surface that mounts later and counts surfaces', () => {
    publishLiveCode('f', { text: 'a' });
    const seen: (LiveCodeFrame | undefined)[] = [];
    expect(liveCodeSurfaceMounted('f')).toBe(false);
    const stop = subscribeLiveCode('f', (frame) => seen.push(frame));
    expect(liveCodeSurfaceMounted('f')).toBe(true);
    publishLiveCode('f', { text: 'ab' });
    clearLiveCode('f');
    expect(seen).toEqual([{ text: 'a' }, { text: 'ab' }, undefined]);
    stop();
    expect(liveCodeSurfaceMounted('f')).toBe(false);
  });

  it("keeps a visitor's edit in the stored frame so a later surface does not undo it", () => {
    publishLiveCode('f', { text: 'agent', split: true });
    const heard: string[] = [];
    onVisitorCode('f', (text) => heard.push(text));
    reportVisitorCode('f', 'agent plus visitor');
    expect(heard).toEqual(['agent plus visitor']);
    expect(liveCodeFrame('f')).toEqual({
      text: 'agent plus visitor',
      split: true,
    });
  });
});

describe('panelAfter', () => {
  it('replaces the lines, appends on request, and hides', () => {
    const line = (en: string) => ({
      text: { de: en, en },
      tone: 'ok' as const,
    });
    const first = panelAfter(
      undefined,
      {
        kind: 'panel',
        title: { de: 'T', en: 'T' },
        state: 'running',
        lines: [line('a')],
      },
      'en'
    );
    expect(first).toEqual({
      title: 'T',
      state: 'running',
      lines: [{ text: 'a', tone: 'ok' }],
    });
    const second = panelAfter(
      first,
      { kind: 'panel', append: true, state: 'passed', lines: [line('b')] },
      'en'
    );
    expect(second?.lines.map((each) => each.text)).toEqual(['a', 'b']);
    expect(second?.state).toBe('passed');
    expect(second?.title).toBe('T');
    expect(
      panelAfter(second, { kind: 'panel', hide: true }, 'en')
    ).toBeUndefined();
  });
});

describe('text-file adapter', () => {
  it('writes frames, shows a panel and refreshes the preview only on its op', async () => {
    const { deps, log } = fakeDeps();
    const adapter = createTextFileAdapter('html', deps);
    const e = env();
    await adapter.prepare(FILE, e);
    await adapter.open(FILE, e);
    await adapter.apply(typed('<b>x</b>'), MARA, e);
    const last = () => log.frames.at(-1);
    expect(last()?.text).toBe('<p>Start</p>\n<b>x</b>');
    expect(last()?.preview).toBe('<p>Start</p>\n');
    expect(last()?.split).toBe(true);

    await adapter.apply({ kind: 'preview' }, MARA, e);
    expect(last()?.preview).toBe('<p>Start</p>\n<b>x</b>');

    await adapter.apply(
      {
        kind: 'panel',
        title: { de: 'L', en: 'Run' },
        state: 'running',
        lines: [],
      },
      MARA,
      e
    );
    expect(last()?.panel?.title).toBe('Run');
  });

  it('adopts a visitor edit instead of undoing it, then keeps writing after it', async () => {
    const { deps, log } = fakeDeps();
    const adapter = createTextFileAdapter('code', deps);
    const e = env();
    await adapter.prepare({ ...FILE, fileType: 'ts' }, e);
    await adapter.open({ ...FILE, fileType: 'ts' }, e);
    await adapter.apply(typed('one'), MARA, e);
    reportVisitorCode(FILE.id, '<p>Start</p>\nVISITOR one');
    await adapter.apply(typed(' two'), MARA, e);
    expect(log.frames.at(-1)?.text).toBe('<p>Start</p>\nVISITOR one two');
  });

  it('starts every run from the seed, with no panel or split left over', async () => {
    const { deps, log } = fakeDeps();
    const adapter = createTextFileAdapter('html', deps);
    const e = env();
    await adapter.prepare(FILE, e);
    await adapter.open(FILE, e);
    await adapter.apply(typed('junk'), MARA, e);
    await adapter.reset(FILE, e);
    expect(log.ensured.at(-1)).toBe('<p>Start</p>\n');
    expect(log.frames.at(-1)).toEqual({ text: '<p>Start</p>\n' });
    expect(log.cleared).toBe(1);
    expect(liveCodeFrame(FILE.id)).toBeUndefined();
    // Twice is the same as once.
    await adapter.reset(FILE, e);
    expect(log.ensured.at(-1)).toBe('<p>Start</p>\n');
  });

  it('stores what was written when it finishes', async () => {
    const { deps, log } = fakeDeps();
    const adapter = createTextFileAdapter('html', deps);
    const e = env();
    await adapter.prepare(FILE, e);
    await adapter.open(FILE, e);
    await adapter.apply(typed('end'), MARA, e);
    await adapter.finish(FILE, e);
    expect(log.written).toEqual(['<p>Start</p>\nend']);
  });
});

function stubAdapter(name: string, calls: string[]): EditorAdapter {
  return {
    kind: 'code',
    prepare: async (file) => void calls.push(`${name}.prepare:${file.id}`),
    open: async () => void calls.push(`${name}.open`),
    apply: async (op, agent) =>
      void calls.push(`${name}.apply:${agent.id}:${op.kind}`),
    presence: async (agent) => void calls.push(`${name}.presence:${agent.id}`),
    reset: async (file) => void calls.push(`${name}.reset:${file.id}`),
    finish: async (file) => void calls.push(`${name}.finish:${file.id}`),
  };
}

describe('code adapter with documentation', () => {
  const JONAS: AgentSpec = {
    id: 'jonas',
    name: 'Jonas',
    color: 'teal',
    role: 'writer',
  };
  const PARALLEL: LiveFileRef = {
    ...FILE,
    id: CODE_PARALLEL_FILE_ID,
    fileType: 'ts',
  };

  it('hands the documentation agent to the notes adapter and the rest to the code one', async () => {
    const calls: string[] = [];
    const routes: string[] = [];
    const adapter = createCodeDocsAdapter(stubAdapter('code', calls), {
      loadDocs: async () => stubAdapter('docs', calls),
      showRoute: (route) => routes.push(route),
    });
    const e = env(true);
    await adapter.prepare(PARALLEL, e);
    await adapter.apply(typed('x'), MARA, e);
    await adapter.apply({ kind: 'block' }, JONAS, e);
    await adapter.reset(PARALLEL, e);
    await adapter.finish(PARALLEL, e);
    expect(calls).toEqual([
      `code.prepare:${CODE_PARALLEL_FILE_ID}`,
      `docs.prepare:${CODE_PARALLEL_DOCS_FILE.id}`,
      'code.apply:mara:insert',
      'docs.apply:jonas:block',
      `code.reset:${CODE_PARALLEL_FILE_ID}`,
      `docs.reset:${CODE_PARALLEL_DOCS_FILE.id}`,
      `code.finish:${CODE_PARALLEL_FILE_ID}`,
      `docs.finish:${CODE_PARALLEL_DOCS_FILE.id}`,
    ]);
  });

  it('switches the one pane on a phone only', async () => {
    const calls: string[] = [];
    const routes: string[] = [];
    const adapter = createCodeDocsAdapter(stubAdapter('code', calls), {
      loadDocs: async () => stubAdapter('docs', calls),
      showRoute: (route) => routes.push(route),
    });
    await adapter.prepare(PARALLEL, env(true));
    await adapter.apply({ kind: 'show', file: 'docs' }, MARA, env(true));
    await adapter.apply({ kind: 'show', file: 'code' }, MARA, env(true));
    await adapter.apply({ kind: 'show', file: 'docs' }, MARA, env(false));
    expect(routes).toEqual([
      CODE_PARALLEL_DOCS_FILE.route({ touch: true }),
      `/code/${CODE_PARALLEL_FILE_ID}`,
    ]);
  });

  it('plays a plain code scene without loading the notes adapter', async () => {
    const calls: string[] = [];
    let loaded = false;
    const adapter = createCodeDocsAdapter(stubAdapter('code', calls), {
      loadDocs: async () => {
        loaded = true;
        return stubAdapter('docs', calls);
      },
    });
    await adapter.prepare(FILE, env());
    await adapter.apply({ kind: 'block' }, { ...MARA, id: 'jonas' }, env());
    expect(loaded).toBe(false);
    expect(calls).toEqual(['code.prepare:file-1', 'code.apply:jonas:block']);
  });
});
