/**
 * Asking the live agent for its examples: the request runs the tutorial of
 * the world on screen. The tutorial's scenes and the loaded world are stood
 * in; the catalogue, the matcher and the runner are the real ones.
 */
import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { activateWorldPackById } from '../../seed/world';
import { loadGermanPhrases } from '../commands/phrases';
import { type AgentStep, call, pause } from '../core/script';
import { closeStage, isSpeaking, startLine } from '../show/state';
import { createLiveAgent, type LiveAgent } from './agent';
import { openLesson, setOpenLesson } from './tour-link';

const lesson = vi.hoisted(() => ({
  build: vi.fn(),
  after: vi.fn(async () => undefined),
}));

vi.mock('../scripts', async (original) => ({
  ...(await original<object>()),
  lessonScript: lesson.build,
}));
vi.mock('../../store/current', () => ({
  getDemoStore: () => ({
    locale: 'de',
    table: () => ({ list: () => [], get: () => undefined }),
    kv: { get: () => undefined },
  }),
}));

let dispose: () => void;
let agent: LiveAgent;

beforeEach(async () => {
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  await loadGermanPhrases();
  lesson.build.mockReturnValue({
    scenes: [{ id: 'kira-tag:ueberblick', title: 'Overview', steps: [] }],
    after: lesson.after,
  });
  createRoot((end) => {
    dispose = end;
    agent = createLiveAgent({ brands: () => ({ activeId: 'kira', kits: [] }) });
  });
});

afterEach(() => {
  dispose();
  vi.unstubAllGlobals();
  activateWorldPackById('alpenblick');
  vi.clearAllMocks();
});

describe('a request for the examples', () => {
  it.each(['See examples and try them', 'Zeig mir Beispiele', 'tutorial'])(
    'runs the tutorial for "%s"',
    async (request) => {
      activateWorldPackById('kira');
      const answer = await agent.ask(request);

      expect(answer.params).toEqual({ chapter: 'examples' });
      expect(answer.result?.status).toBe('done');
      expect(agent.state.scenes.map(({ id }) => id)).toEqual([
        'kira-tag:ueberblick',
      ]);
      expect(lesson.after).toHaveBeenCalledOnce();
    }
  );

  it('remembers that it was the tutorial, for another round', async () => {
    activateWorldPackById('kira');
    await agent.ask('Zeig mir Beispiele');

    expect(agent.state.mode).toBe('lesson');
  });

  it('names no examples in a world without a tutorial', () => {
    activateWorldPackById('alpenblick');
    const { chapters = [] } = agent.catalogue().context.world;

    expect(agent.lesson()).toBeUndefined();
    expect(chapters.map(({ id }) => id)).not.toContain('examples');
  });
});

describe('another part of a tutorial', () => {
  it('begins at once, whatever is being said', async () => {
    activateWorldPackById('kira');
    let speaking: boolean | undefined;
    const say = call(() =>
      startLine('one', 'A line of some length. '.repeat(9))
    );
    const listen = call(() => {
      speaking = isSpeaking();
    });
    const sceneOf = (id: string, steps: AgentStep[]) => ({
      id: `kira-tag:${id}`,
      title: id,
      steps,
    });
    lesson.build.mockReturnValue({
      scenes: [
        sceneOf('one', [say, pause(60_000)]),
        sceneOf('two', [pause(60_000)]),
        sceneOf('three', [listen]),
      ],
      after: lesson.after,
    });

    const played = agent.runChapter('kira-tag', { learn: true });
    await vi.waitFor(() => expect(isSpeaking()).toBe(true));
    agent.goToScene('kira-tag:three');
    expect((await played).status).toBe('done');
    expect(speaking).toBe(false);
    closeStage();
  });
});

describe('a tutorial’s case that cannot go on', () => {
  const sceneOf = (id: string, steps: AgentStep[]) => ({
    id: `kira-tag:${id}`,
    title: id,
    steps,
  });
  const missing = call(
    () => {
      throw new Error('not on this page');
    },
    { retries: 0 }
  );

  beforeEach(() => {
    activateWorldPackById('kira');
    vi.spyOn(console, 'warn').mockReturnValue(undefined);
  });
  afterEach(() => {
    vi.mocked(console.warn).mockRestore();
  });

  it('goes back to the overview instead of ending', async () => {
    const seen: unknown[] = [];
    const look = call(() => {
      const { run } = agent.state;
      seen.push(run?.status, lesson.after.mock.calls.length);
      seen.push(run?.outcomes.map(({ status }) => status));
    });
    lesson.build.mockReturnValue({
      scenes: [
        sceneOf('one', [missing]),
        sceneOf('two', [pause(60_000)]),
        sceneOf('auswahl', [look]),
      ],
      after: lesson.after,
    });

    agent.stage.say('left behind by the run before');
    const result = await agent.runChapter('kira-tag', { learn: true });
    expect(seen).toEqual(['running', 0, ['failed']]);
    expect(agent.stage.state.bubble).toBeUndefined();
    expect(result.status).toBe('done');
    expect(lesson.after).toHaveBeenCalledOnce();
  });

  it('ends where the overview itself cannot be shown', async () => {
    lesson.build.mockReturnValue({
      scenes: [sceneOf('one', [missing]), sceneOf('auswahl', [missing])],
      after: lesson.after,
    });
    const result = await agent.runChapter('kira-tag', { learn: true });
    expect(result.status).toBe('failed');
    expect(result.outcomes).toHaveLength(2);
    expect(agent.state.run?.status).toBe('failed');
  });
});

describe('the address of a tutorial', () => {
  it('names it while it is open, and not after it was left', async () => {
    activateWorldPackById('kira');
    lesson.build.mockReturnValue({
      scenes: [{ id: 'kira-tag:one', title: 'One', steps: [pause(60_000)] }],
      after: lesson.after,
    });
    const played = agent.runChapter('kira-tag', { learn: true });
    await vi.waitFor(() => expect(openLesson()).toBe('kira-tag'));

    lesson.after.mockImplementationOnce(async () => {
      // A reload while the data goes back must not open it again.
      expect(openLesson()).toBeUndefined();
    });
    await agent.stop();
    await played;
    expect(openLesson()).toBeUndefined();
  });

  it('forgets one that this page cannot play', async () => {
    setOpenLesson('kira-tag');
    await agent.runChapter('no-such-chapter', { learn: true });
    expect(openLesson()).toBeUndefined();
  });
});

describe('one tutorial after the other', () => {
  const start = () => agent.runChapter('kira-tag', { learn: true });

  beforeEach(() => activateWorldPackById('kira'));

  it('plays again after one that could not give its data back', async () => {
    const report = vi.spyOn(console, 'error').mockReturnValue(undefined);
    lesson.after.mockRejectedValueOnce(new Error('no way back'));

    expect((await start()).status).toBe('done');
    expect(report).toHaveBeenCalled();
    await agent.stop();
    expect((await start()).status).toBe('done');
    report.mockRestore();
  });

  it('writes the next one with the data the one before gave back', async () => {
    const order: string[] = [];
    lesson.after.mockImplementation(async () => {
      order.push('given back');
    });
    lesson.build.mockImplementation(() => {
      order.push('written');
      return {
        scenes: [{ id: 'kira-tag:one', title: 'One', steps: [pause(60_000)] }],
        after: lesson.after,
      };
    });
    const isPlaying = () =>
      vi.waitFor(() => expect(agent.state.run?.status).toBe('running'));

    const first = start();
    await isPlaying();
    const second = start();
    expect((await first).status).toBe('stopped');
    await isPlaying();
    expect(order).toEqual(['written', 'given back', 'written']);

    await agent.stop();
    await second;
  });
});
