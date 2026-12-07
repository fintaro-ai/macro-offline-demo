import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyPendingWipe } from '../../lifecycle';
import { ORIGINAL_CHOICE, readChoice } from '../../settings/choice';
import { demoLink } from '../../settings/link';
import { writeDemoMeta } from '../../store/meta';
import { DEMO_CONTENT_SECURITY_POLICY } from '../../vite-plugin';
import type { AgentCommand } from '../core/catalogue';
import { commandAnswerSchema } from '../core/model';
import { askClaude, checkClaudeKey, type ProviderFetch } from './anthropic';
import {
  backendChoice,
  claudeApiModel,
  LIVE_AGENT_BACKEND_STORAGE_KEY,
  LIVE_AGENT_CLAUDE_MODELS,
  readBackendChoice,
  setBackendChoice,
} from './choice';
import { askChrome, type ChromeLanguageModel, chromeAiStatus } from './chrome';
import {
  forgetLiveAgentKey,
  isAnthropicKeyShape,
  LIVE_AGENT_KEY_STORAGE_KEY,
  liveAgentKeyStored,
  readLiveAgentKey,
  redactKeys,
  storeLiveAgentKey,
} from './key';
import { ANTHROPIC_API_ORIGIN, isModelProviderUrl } from './provider-host';

const fetchModelProvider = vi.fn<ProviderFetch>();
const localEngine = vi.fn<() => unknown>(() => undefined);

vi.mock('../../runtime/network', () => ({
  fetchModelProvider: (url: string, init: RequestInit) =>
    fetchModelProvider(url, init),
}));
vi.mock('../../ai/local-model', () => ({
  localAiEngine: () => localEngine(),
}));

const KEY = 'sk-ant-api03-DemoKeyForTests_0123456789abcdef';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** Every place a request could carry the key besides its header. */
function requestOutsideHeader(url: string, init: RequestInit): string {
  const { headers: _headers, ...rest } = init;
  return `${url} ${JSON.stringify(rest)} ${String(init.body ?? '')}`;
}

function headerOf(init: RequestInit, name: string): string | undefined {
  return new Headers(init.headers).get(name) ?? undefined;
}

beforeEach(() => {
  localStorage.clear();
  fetchModelProvider.mockReset();
  localEngine.mockReset();
  localEngine.mockReturnValue(undefined);
  setBackendChoice({ backend: 'scripted' });
  Reflect.deleteProperty(globalThis, 'LanguageModel');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the API key', () => {
  it('accepts only an Anthropic key shape', () => {
    expect(isAnthropicKeyShape(KEY)).toBe(true);
    expect(isAnthropicKeyShape(` ${KEY} `)).toBe(true);
    expect(isAnthropicKeyShape('sk-other-0123456789abcdef0123')).toBe(false);
    expect(isAnthropicKeyShape('sk-ant-short')).toBe(false);
    expect(isAnthropicKeyShape(`${KEY} drop table`)).toBe(false);
  });

  it('is stored in this browser only under its own key and can be removed', () => {
    expect(storeLiveAgentKey('not a key')).toBe(false);
    expect(liveAgentKeyStored()).toBe(false);

    expect(storeLiveAgentKey(KEY)).toBe(true);
    expect(readLiveAgentKey()).toBe(KEY);
    const holders = Object.keys(localStorage).filter((name) =>
      localStorage.getItem(name)?.includes(KEY)
    );
    expect(holders).toEqual([LIVE_AGENT_KEY_STORAGE_KEY]);

    forgetLiveAgentKey();
    expect(readLiveAgentKey()).toBeUndefined();
  });

  it('never reaches a copied link, the demo settings or the backend choice', () => {
    storeLiveAgentKey(KEY);
    setBackendChoice({ backend: 'anthropic' });

    const link = demoLink(
      'https://example.test/demo/?demo-tools',
      readChoice(),
      {
        tour: 'tour',
        route: '/mail',
      }
    );
    expect(link).not.toContain('sk-ant');
    expect(JSON.stringify(readChoice())).not.toContain('sk-ant');
    expect(localStorage.getItem(LIVE_AGENT_BACKEND_STORAGE_KEY)).not.toContain(
      'sk-ant'
    );
    expect(demoLink('https://example.test/', ORIGINAL_CHOICE)).not.toContain(
      'sk-ant'
    );
  });

  it('is dropped by a reset and kept by a language switch', () => {
    vi.stubGlobal('indexedDB', { deleteDatabase: vi.fn() });
    storeLiveAgentKey(KEY);
    writeDemoMeta({
      locale: 'de',
      pendingWipe: { scope: 'all', databases: [], keepWorlds: true },
    });
    applyPendingWipe();
    expect(readLiveAgentKey()).toBe(KEY);

    writeDemoMeta({
      locale: 'de',
      pendingWipe: { scope: 'all', databases: [], keepWorlds: false },
    });
    applyPendingWipe();
    expect(readLiveAgentKey()).toBeUndefined();
  });

  it('is masked in any text that might echo it', () => {
    expect(redactKeys(`failed with ${KEY}!`)).toBe('failed with sk-ant-…!');
  });
});

describe('the provider host', () => {
  it('allows the provider endpoints and nothing else', () => {
    expect(isModelProviderUrl(`${ANTHROPIC_API_ORIGIN}/v1/messages`)).toBe(
      true
    );
    expect(
      isModelProviderUrl(`${ANTHROPIC_API_ORIGIN}/v1/models?limit=1`)
    ).toBe(true);
    for (const url of [
      'http://api.anthropic.com/v1/messages',
      'https://api.anthropic.com.evil.example/v1/messages',
      'https://evil.example/v1/messages?u=https://api.anthropic.com',
      'https://user:pass@api.anthropic.com/v1/messages',
      'https://api.anthropic.com:8443/v1/messages',
      'https://api.anthropic.com/v1/files',
      'https://api.anthropic.com/v1/messages#x',
      'https://demo.invalid/v1/messages',
      'not a url',
    ]) {
      expect(isModelProviderUrl(url), url).toBe(false);
    }
  });

  it('is the one remote API origin the page policy lets the page connect to', () => {
    const connect = DEMO_CONTENT_SECURITY_POLICY.split('; ').find((part) =>
      part.startsWith('connect-src ')
    );
    const remote = connect
      ?.split(' ')
      .slice(1)
      .filter((source) => source.startsWith('https:') || source.includes('.'));
    // Besides the provider, only the studio's opt-in font catalog.
    expect(remote).toEqual([
      ANTHROPIC_API_ORIGIN,
      'https://api.fontsource.org',
      'https://cdn.jsdelivr.net',
    ]);
    expect(DEMO_CONTENT_SECURITY_POLICY).not.toMatch(/default-src[^;]*https:/);
  });
});

describe('the Claude client', () => {
  const ask = (fetch: ProviderFetch, model = 'claude-sonnet-5-5') =>
    askClaude({
      fetch,
      key: KEY,
      model,
      system: 'Choose a command.',
      user: 'Zeig mir die Pipeline',
      schema: { type: 'object' },
      signal: new AbortController().signal,
    });

  it('sends the key in its header only, to the messages endpoint', async () => {
    const fetch = vi.fn<ProviderFetch>(async () =>
      jsonResponse({
        stop_reason: 'end_turn',
        content: [
          { type: 'thinking', thinking: '' },
          { type: 'text', text: '{"command":"show-area"}' },
        ],
      })
    );
    const result = await ask(fetch);

    expect(result).toEqual({ ok: true, text: '{"command":"show-area"}' });
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe(`${ANTHROPIC_API_ORIGIN}/v1/messages`);
    if (!url || !init) throw new Error('no request');
    expect(headerOf(init, 'x-api-key')).toBe(KEY);
    expect(requestOutsideHeader(url, init)).not.toContain(KEY);
    expect(headerOf(init, 'anthropic-dangerous-direct-browser-access')).toBe(
      'true'
    );

    const body = JSON.parse(String(init.body));
    expect(body.model).toBe('claude-sonnet-5-5');
    expect(body.output_config).toEqual({
      effort: 'low',
      format: { type: 'json_schema', schema: { type: 'object' } },
    });
    expect(body.fallbacks).toBe('default');
    expect(headerOf(init, 'anthropic-beta')).toBe(
      'server-side-fallback-2026-07-01'
    );
    // Sampling parameters and disabled thinking are refused by these models.
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('thinking');
  });

  it('asks Haiku without the fallback it does not take', async () => {
    const fetch = vi.fn<ProviderFetch>(async () =>
      jsonResponse({ content: [{ type: 'text', text: '{}' }] })
    );
    await ask(fetch, 'claude-haiku-5-5');
    const init = fetch.mock.calls[0]?.[1];
    if (!init) throw new Error('no request');
    expect(JSON.parse(String(init.body))).not.toHaveProperty('fallbacks');
    expect(headerOf(init, 'anthropic-beta')).toBeUndefined();
  });

  it.each([
    [401, 'unauthorized'],
    [403, 'unauthorized'],
    [429, 'rate-limited'],
    [529, 'overloaded'],
    [400, 'bad-answer'],
  ])(
    'reads status %i as %s, without the provider text',
    async (status, error) => {
      const fetch = vi.fn<ProviderFetch>(async () =>
        jsonResponse({ error: { message: `bad key ${KEY}` } }, status)
      );
      const result = await ask(fetch);
      expect(result).toEqual({ ok: false, error });
      expect(JSON.stringify(result)).not.toContain(KEY);
    }
  );

  it('reports refusals, cut-off answers and failed sends by code', async () => {
    expect(
      await ask(async () =>
        jsonResponse({ stop_reason: 'refusal', content: [] })
      )
    ).toEqual({ ok: false, error: 'refused' });
    expect(
      await ask(async () =>
        jsonResponse({
          stop_reason: 'max_tokens',
          content: [{ type: 'text', text: '{"comm' }],
        })
      )
    ).toEqual({ ok: false, error: 'bad-answer' });
    expect(
      await ask(async () => {
        throw new TypeError(`Failed to fetch with ${KEY}`);
      })
    ).toEqual({ ok: false, error: 'network' });
  });

  it('checks a key against the models list', async () => {
    const fetch = vi.fn<ProviderFetch>(async () => jsonResponse({ data: [] }));
    expect(
      await checkClaudeKey({
        fetch,
        key: KEY,
        signal: new AbortController().signal,
      })
    ).toEqual({ ok: true });
    const [url, init] = fetch.mock.calls[0] ?? [];
    if (!url || !init) throw new Error('no request');
    expect(url).toBe(`${ANTHROPIC_API_ORIGIN}/v1/models?limit=1`);
    expect(init.method).toBe('GET');
    expect(requestOutsideHeader(url, init)).not.toContain(KEY);
  });
});

describe('the backend choice', () => {
  it('defaults to the scripted matcher with the app’s default Claude model', () => {
    localStorage.clear();
    expect(readBackendChoice()).toEqual({
      backend: 'scripted',
      claudeModel: LIVE_AGENT_CLAUDE_MODELS[0],
    });
  });

  it('remembers a valid choice and ignores anything else', () => {
    setBackendChoice({
      backend: 'anthropic',
      claudeModel: 'anthropic/claude-opus-5-5',
    });
    expect(readBackendChoice()).toEqual({
      backend: 'anthropic',
      claudeModel: 'anthropic/claude-opus-5-5',
    });

    localStorage.setItem(
      LIVE_AGENT_BACKEND_STORAGE_KEY,
      JSON.stringify({ backend: 'shell', claudeModel: 'openai/gpt-6-astra' })
    );
    expect(readBackendChoice().backend).toBe('scripted');
    expect(readBackendChoice().claudeModel).toBe(LIVE_AGENT_CLAUDE_MODELS[0]);
  });

  it('offers only Claude models and sends their API ids', () => {
    expect(
      LIVE_AGENT_CLAUDE_MODELS.every((id) => id.startsWith('anthropic/'))
    ).toBe(true);
    expect(claudeApiModel('anthropic/claude-sonnet-5-5')).toBe(
      'claude-sonnet-5-5'
    );
  });
});

describe('the active planner', () => {
  it('is none for the scripted default without a local model', async () => {
    const { activePlanner } = await import('./planner');
    expect(activePlanner()).toBeUndefined();
  });

  it('keeps the local model behind the matcher in the scripted default', async () => {
    const { activePlanner } = await import('./planner');
    localEngine.mockReturnValue({ modelId: 'local', generate: vi.fn() });
    expect(activePlanner()).toMatchObject({
      backend: 'scripted',
      first: false,
    });
  });

  it('is none for Claude without a key, so nothing is sent', async () => {
    const { activePlanner } = await import('./planner');
    setBackendChoice({ backend: 'anthropic' });
    expect(activePlanner()).toBeUndefined();
    expect(fetchModelProvider).not.toHaveBeenCalled();
  });

  it('asks Claude first with the stored key and the chosen model', async () => {
    const { activePlanner, lastPlannerIssue } = await import('./planner');
    storeLiveAgentKey(KEY);
    setBackendChoice({
      backend: 'anthropic',
      claudeModel: 'anthropic/claude-haiku-5-5',
    });
    fetchModelProvider.mockResolvedValue(
      jsonResponse({ content: [{ type: 'text', text: '{"command":"none"}' }] })
    );
    const planner = activePlanner();
    expect(planner).toMatchObject({ backend: 'anthropic', first: true });

    const answer = await planner?.choose(
      [
        { role: 'system', content: 'Pick one.' },
        { role: 'user', content: 'Hallo' },
      ],
      { type: 'object' }
    );
    expect(answer).toBe('{"command":"none"}');
    const [url, init] = fetchModelProvider.mock.calls[0] ?? [];
    if (!url || !init) throw new Error('no request');
    expect(isModelProviderUrl(url)).toBe(true);
    expect(headerOf(init, 'x-api-key')).toBe(KEY);
    expect(JSON.parse(String(init.body)).model).toBe('claude-haiku-5-5');
    expect(lastPlannerIssue()).toBeUndefined();
  });

  it('records a refused key by code and logs no key', async () => {
    const { activePlanner, lastPlannerIssue } = await import('./planner');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    storeLiveAgentKey(KEY);
    setBackendChoice({ backend: 'anthropic' });
    fetchModelProvider.mockResolvedValue(jsonResponse({}, 401));

    expect(
      await activePlanner()?.choose([{ role: 'user', content: 'x' }], {})
    ).toBeUndefined();
    expect(lastPlannerIssue()).toEqual({
      backend: 'anthropic',
      error: 'unauthorized',
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(KEY);
  });

  it('does not send a key removed after the planner was picked', async () => {
    const { activePlanner } = await import('./planner');
    storeLiveAgentKey(KEY);
    setBackendChoice({ backend: 'anthropic' });
    const planner = activePlanner();
    forgetLiveAgentKey();
    expect(await planner?.choose([{ role: 'user', content: 'x' }], {})).toBe(
      undefined
    );
    expect(fetchModelProvider).not.toHaveBeenCalled();
  });

  it('uses Chrome’s model only where the browser has one', async () => {
    const { activePlanner } = await import('./planner');
    setBackendChoice({ backend: 'chrome' });
    expect(activePlanner()).toBeUndefined();

    vi.stubGlobal('LanguageModel', fakeChrome('available').api);
    expect(activePlanner()).toMatchObject({ backend: 'chrome', first: true });
    expect(backendChoice().backend).toBe('chrome');
  });
});

function fakeChrome(
  availability: string | ((languages: string[]) => string),
  answer = '{"command":"none"}'
) {
  const prompt = vi.fn(async () => answer);
  const destroy = vi.fn();
  const create = vi.fn(async () => ({ prompt, destroy }));
  const api: ChromeLanguageModel = {
    availability: vi.fn(async (options) => {
      const languages = options?.expectedInputs[0]?.languages ?? [];
      const result =
        typeof availability === 'function'
          ? availability(languages)
          : availability;
      if (
        result === 'available' ||
        result === 'downloadable' ||
        result === 'downloading'
      ) {
        return result;
      }
      return 'unavailable';
    }),
    create,
  };
  return { api, create, prompt, destroy };
}

describe('Chrome’s built-in model', () => {
  it('reports each state, unsupported without the API', async () => {
    expect(await chromeAiStatus(undefined)).toBe('unsupported');
    expect(await chromeAiStatus(fakeChrome('unavailable').api)).toBe(
      'unavailable'
    );
    expect(await chromeAiStatus(fakeChrome('downloadable').api)).toBe(
      'downloadable'
    );
    // German input not supported, English is: still usable.
    const englishOnly = fakeChrome((languages) =>
      languages.includes('de') ? 'unavailable' : 'available'
    );
    expect(await chromeAiStatus(englishOnly.api)).toBe('available');
  });

  it('answers with the schema as its constraint and frees its session', async () => {
    const chrome = fakeChrome('available');
    const schema = { type: 'object' };
    const answer = await askChrome({
      system: 'Pick one.',
      user: 'Hallo',
      schema,
      signal: new AbortController().signal,
      api: chrome.api,
    });
    expect(answer).toBe('{"command":"none"}');
    expect(chrome.create).toHaveBeenCalledWith(
      expect.objectContaining({
        initialPrompts: [{ role: 'system', content: 'Pick one.' }],
      })
    );
    expect(chrome.prompt).toHaveBeenCalledWith(
      'Hallo',
      expect.objectContaining({ responseConstraint: schema })
    );
    expect(chrome.destroy).toHaveBeenCalled();
  });

  it('does not start a download by itself', async () => {
    const chrome = fakeChrome('downloadable');
    expect(
      await askChrome({
        system: '',
        user: 'x',
        schema: {},
        signal: new AbortController().signal,
        api: chrome.api,
      })
    ).toBeUndefined();
    expect(chrome.create).not.toHaveBeenCalled();
  });
});

describe('the answer schema', () => {
  it('names the catalogue’s commands, none, and their parameters', () => {
    const commands = [
      { id: 'show-area', params: [{ name: 'area' }] },
      { id: 'open-person', params: [{ name: 'person' }, { name: 'area' }] },
    ] as unknown as AgentCommand[];
    const schema = commandAnswerSchema(commands);
    expect(schema.properties.command).toEqual({
      type: 'string',
      enum: ['show-area', 'open-person', 'none'],
    });
    expect(schema.properties.params).toEqual({
      type: 'object',
      properties: { area: { type: 'string' }, person: { type: 'string' } },
      additionalProperties: false,
    });
    expect(schema.additionalProperties).toBe(false);
  });
});
