/**
 * `?demo-live=<scene>[&demo-live-agents=n]`: read once, removed from the
 * address, handed over once; a bad value asks for nothing.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyLiveEditBootParam,
  liveAgentCountOf,
  liveEditLinked,
  liveSceneIdOf,
  liveSpeedOf,
  MAX_LIVE_AGENTS,
  readLiveEditRequest,
  resetLiveEditRequest,
  takeLiveEditRequest,
} from './request';

afterEach(() => {
  history.replaceState(null, '', '/');
  resetLiveEditRequest();
});

describe('values', () => {
  it('takes a kebab-case scene id in any case and refuses the rest', () => {
    expect(liveSceneIdOf('markdown-single')).toBe('markdown-single');
    expect(liveSceneIdOf(' Markdown-Single ')).toBe('markdown-single');
    expect(liveSceneIdOf('')).toBeUndefined();
    expect(liveSceneIdOf(null)).toBeUndefined();
    expect(liveSceneIdOf('a b')).toBeUndefined();
    expect(liveSceneIdOf('../x')).toBeUndefined();
    expect(liveSceneIdOf('a'.repeat(65))).toBeUndefined();
  });

  it('takes whole agent counts from 1 to the limit', () => {
    expect(liveAgentCountOf('1')).toBe(1);
    expect(liveAgentCountOf('3')).toBe(3);
    expect(liveAgentCountOf(String(MAX_LIVE_AGENTS))).toBe(MAX_LIVE_AGENTS);
    expect(liveAgentCountOf('0')).toBeUndefined();
    expect(liveAgentCountOf(String(MAX_LIVE_AGENTS + 1))).toBeUndefined();
    expect(liveAgentCountOf('2.5')).toBeUndefined();
    expect(liveAgentCountOf('-1')).toBeUndefined();
    expect(liveAgentCountOf('many')).toBeUndefined();
    expect(liveAgentCountOf(undefined)).toBeUndefined();
  });

  it('takes speed words in both languages and numbers within range', () => {
    expect(liveSpeedOf('slow')).toBe(0.5);
    expect(liveSpeedOf('langsam')).toBe(0.5);
    expect(liveSpeedOf('normal')).toBe(1);
    expect(liveSpeedOf('fast')).toBe(2);
    expect(liveSpeedOf('2x')).toBe(2);
    expect(liveSpeedOf('1,5')).toBe(1.5);
    expect(liveSpeedOf('100')).toBeUndefined();
    expect(liveSpeedOf('soon')).toBeUndefined();
  });
});

describe('a link', () => {
  it('reads the scene, the agents and the speed from a query', () => {
    expect(
      readLiveEditRequest(
        '?demo-live=Markdown-Single&demo-live-agents=2&demo-live-speed=fast'
      )
    ).toEqual({ sceneId: 'markdown-single', agents: 2, speed: 2 });
    expect(readLiveEditRequest('?demo-live=a')).toEqual({
      sceneId: 'a',
      agents: undefined,
      speed: undefined,
    });
  });

  it('asks for nothing without a usable scene id', () => {
    expect(readLiveEditRequest('')).toBeUndefined();
    expect(readLiveEditRequest('?demo-live')).toBeUndefined();
    expect(readLiveEditRequest('?demo-live=no%20way')).toBeUndefined();
    expect(readLiveEditRequest('?demo-live-agents=2')).toBeUndefined();
  });

  it('keeps the request for the page, removes the parameters and hands it over once', () => {
    history.replaceState(
      null,
      '',
      '/app/?demo-tools&demo-live=markdown-single&demo-live-agents=2&demo-live-speed=slow#/home'
    );
    applyLiveEditBootParam();
    // Other parameters stay (URLSearchParams writes a bare one as `demo-tools=`).
    expect(location.search).toMatch(/^\?demo-tools=?$/);
    expect(location.hash).toBe('#/home');
    expect(liveEditLinked()).toBe(true);
    expect(takeLiveEditRequest()).toEqual({
      sceneId: 'markdown-single',
      agents: 2,
      speed: 0.5,
    });
    expect(takeLiveEditRequest()).toBeUndefined();
    // The feature stays on for the page that was opened with the link.
    expect(liveEditLinked()).toBe(true);
  });

  it('still turns the feature on for a malformed id, with nothing to play', () => {
    history.replaceState(null, '', '/app/?demo-live=%20');
    applyLiveEditBootParam();
    expect(location.search).toBe('');
    expect(liveEditLinked()).toBe(true);
    expect(takeLiveEditRequest()).toBeUndefined();
  });

  it('changes nothing without the parameter', () => {
    history.replaceState(null, '', '/app/?demo-tools');
    applyLiveEditBootParam();
    expect(location.search).toBe('?demo-tools');
    expect(liveEditLinked()).toBe(false);
    expect(takeLiveEditRequest()).toBeUndefined();
  });
});
