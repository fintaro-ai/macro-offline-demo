import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  chooseLocalModel,
  isLocalModelManifest,
  LOCAL_MODELS,
} from './catalog';
import type { GenerationChunk, LocalEngine } from './engine';
import {
  folderPath,
  HOSTED_MODELS_META,
  hostedModelsUrl,
  openHostedModels,
  openModelFolder,
} from './folder';
import { detectGpu } from './gpu';
import {
  buildMessages,
  CitationStream,
  gatherSources,
  keywordsOf,
  type RagSource,
  sourcesLine,
} from './rag';

const SOURCES: RagSource[] = [
  {
    id: 'doc-1',
    kind: 'document',
    name: 'Angebot Donautal Logistik – Flottenmodul',
    text: '# Angebot\n120 Lizenzen zum Jahrespreis von 113.760 € (Business-Plan).',
    snippets: ['120 <macro_em>Lizenzen</macro_em> zum Jahrespreis'],
    updatedAt: '2026-11-25T09:00:00.000Z',
    chip: '<m-document-mention>{"documentId":"doc-1","blockName":"md","documentName":"Angebot Donautal"}</m-document-mention>',
  },
  {
    id: 'mail-1',
    kind: 'email',
    name: 'Rückfrage zum Angebot',
    text: 'Sehr geehrte Frau Hofer, können Sie den Rabatt für 3 Jahre bestätigen?',
    snippets: [],
    chip: '<m-document-mention>{"documentId":"mail-1","blockName":"email","documentName":"Rückfrage zum Angebot"}</m-document-mention>',
  },
];

describe('catalog', () => {
  it('prefers the default family and the GPU’s precision', () => {
    const ids = LOCAL_MODELS.map((model) => model.id);
    expect(chooseLocalModel(ids, true)?.id).toBe(
      'Qwen2.5-1.5B-Instruct-q4f16_1-MLC'
    );
    expect(chooseLocalModel(ids, false)?.id).toBe(
      'Qwen2.5-1.5B-Instruct-q4f32_1-MLC'
    );
    expect(
      chooseLocalModel(['Qwen2.5-1.5B-Instruct-q4f16_1-MLC'], false)
    ).toBeUndefined();
    expect(
      chooseLocalModel(['Qwen2.5-0.5B-Instruct-q4f32_1-MLC'], true)?.id
    ).toBe('Qwen2.5-0.5B-Instruct-q4f32_1-MLC');
  });

  it('recognizes manifests', () => {
    expect(
      isLocalModelManifest({
        format: 1,
        models: [{ id: 'x', lib: 'libs/x.wasm', files: [] }],
      })
    ).toBe(true);
    expect(isLocalModelManifest({ format: 2, models: [] })).toBe(false);
    expect(isLocalModelManifest(null)).toBe(false);
  });
});

describe('gpu detection', () => {
  const adapter = (limits: Record<string, number>, f16 = true) => ({
    features: { has: (feature: string) => f16 && feature === 'shader-f16' },
    limits,
    info: { vendor: 'nvidia', architecture: 'ampere', description: '' },
  });
  const goodLimits = {
    maxBufferSize: 2 ** 30,
    maxStorageBufferBindingSize: 2 ** 30,
    maxComputeWorkgroupStorageSize: 32_768,
    maxStorageBuffersPerShaderStage: 10,
  };

  it('needs a secure context and WebGPU', async () => {
    expect(
      await detectGpu({ isSecureContext: false, gpu: undefined })
    ).toMatchObject({ reason: 'insecure-context' });
    expect(
      await detectGpu({ isSecureContext: true, gpu: undefined })
    ).toMatchObject({ reason: 'no-webgpu' });
  });

  it('retries a null adapter and checks the limits', async () => {
    let calls = 0;
    const flaky = {
      requestAdapter: async () => (++calls < 2 ? null : adapter(goodLimits)),
    };
    const found = await detectGpu({
      isSecureContext: true,
      gpu: flaky,
      retryDelaysMs: [0, 0, 0],
    });
    expect(found).toMatchObject({
      supported: true,
      gpu: { f16: true, vendor: 'nvidia' },
    });
    expect(calls).toBe(2);

    const weak = {
      requestAdapter: async () =>
        adapter({ ...goodLimits, maxStorageBuffersPerShaderStage: 8 }),
    };
    expect(
      await detectGpu({ isSecureContext: true, gpu: weak, retryDelaysMs: [0] })
    ).toMatchObject({
      supported: false,
      reason: 'limits',
      detail: 'maxStorageBuffersPerShaderStage',
    });
    const none = { requestAdapter: async () => null };
    expect(
      await detectGpu({
        isSecureContext: true,
        gpu: none,
        retryDelaysMs: [0, 0],
      })
    ).toMatchObject({ reason: 'no-adapter' });
  });
});

describe('model folder', () => {
  // jsdom's Blob has no text(); the browser's has.
  const Blob = NodeBlob as unknown as typeof globalThis.Blob;
  const model = LOCAL_MODELS[0]!;
  const files: Record<string, Blob> = {
    'models/manifest.json': new Blob([
      JSON.stringify({
        format: 1,
        webllm: '0.2.89',
        modelLibVersion: 'v0_2_87/base',
        createdAt: '2026-11-29T00:00:00.000Z',
        models: [
          {
            id: model.id,
            repo: model.repo,
            revision: model.revision,
            lib: `libs/${model.lib}`,
            files: [
              { path: `${model.id}/mlc-chat-config.json`, size: 2 },
              { path: `libs/${model.lib}`, size: 3 },
            ],
          },
        ],
      }),
    ]),
    [`models/${model.id}/mlc-chat-config.json`]: new Blob(['{}']),
    [`models/libs/${model.lib}`]: new Blob(['abc']),
  };
  const source = {
    get: async (path: string) => files[path],
    list: async () => Object.keys(files),
  };

  it('maps Hugging Face paths to the folder', () => {
    expect(folderPath(`${model.id}/resolve/main/tokenizer.json`)).toBe(
      `${model.id}/tokenizer.json`
    );
    expect(folderPath('libs/x.wasm')).toBe('libs/x.wasm');
  });

  it('finds models/ inside a picked parent folder and checks sizes', async () => {
    const result = await openModelFolder(source, 'Macro-Demo', 'files');
    expect(result).toMatchObject({
      ok: true,
      folder: { complete: [model.id], problems: [] },
    });
  });

  it('reports missing and damaged files', async () => {
    const broken = {
      ...source,
      get: async (path: string) =>
        path.endsWith('.wasm') ? new Blob(['x']) : files[path],
    };
    const result = await openModelFolder(broken, 'models', 'files');
    expect(result).toMatchObject({
      ok: false,
      reason: 'incomplete',
      folder: { problems: [`libs/${model.lib}`] },
    });
    const empty = { get: async () => undefined, list: async () => [] };
    expect(await openModelFolder(empty, 'x', 'files')).toMatchObject({
      ok: false,
      reason: 'no-manifest',
    });
  });

  describe('hosted on the site', () => {
    const name = (content: string) => {
      const meta = document.createElement('meta');
      meta.name = HOSTED_MODELS_META;
      meta.content = content;
      document.head.append(meta);
    };

    afterEach(() => {
      document.head
        .querySelectorAll(`meta[name="${HOSTED_MODELS_META}"]`)
        .forEach((meta) => meta.remove());
      vi.unstubAllGlobals();
    });

    it('names a folder of the page’s own origin only', () => {
      expect(hostedModelsUrl()).toBeUndefined();
      name('./models');
      expect(hostedModelsUrl()?.href).toBe(
        new URL('models/', document.baseURI).href
      );
      document.head.querySelector('meta[name]')?.remove();
      name('https://models.invalid/qwen/');
      expect(hostedModelsUrl()).toBeUndefined();
    });

    it('reads the manifest and fetches a model file from the site', async () => {
      name('./models/');
      const requested: string[] = [];
      vi.stubGlobal('fetch', async (input: URL) => {
        const base = new URL('models/', document.baseURI).href;
        const path = `models/${decodeURIComponent(input.href.slice(base.length))}`;
        requested.push(path);
        const blob = files[path];
        return { ok: Boolean(blob), blob: async () => blob } as Response;
      });
      const result = await openHostedModels();
      expect(result).toMatchObject({
        ok: true,
        folder: { kind: 'hosted', complete: [model.id], problems: [] },
      });
      // One request per visit: the files are fetched when a model loads.
      expect(requested).toEqual(['models/manifest.json']);
    });

    it('stays silent without a readable manifest', async () => {
      expect(await openHostedModels()).toBeUndefined();
      name('./models/');
      vi.stubGlobal('fetch', async () => ({ ok: false }) as Response);
      expect(await openHostedModels()).toMatchObject({
        ok: false,
        reason: 'no-manifest',
      });
    });
  });
});

describe('retrieval and prompt', () => {
  it('picks specific keywords', () => {
    expect(
      keywordsOf(
        'Was hat Donautal Logistik zum Angebot mit 120 Lizenzen gefragt?'
      )
    ).toEqual(['Donautal', 'Logistik', 'Lizenzen', 'Angebot']);
  });

  it('merges results of the question and its keywords', () => {
    const calls: string[] = [];
    const hits = gatherSources('Rabatt für Donautal', (query) => {
      calls.push(query);
      return query === 'Donautal'
        ? [SOURCES[0]!, SOURCES[1]!]
        : query === 'Rabatt'
          ? [SOURCES[1]!]
          : [];
    });
    expect(calls[0]).toBe('Rabatt für Donautal');
    expect(hits.map((hit) => hit.id)).toEqual(['mail-1', 'doc-1']);
  });

  it('builds a grounded German prompt within budget', () => {
    const messages = buildMessages({
      locale: 'de',
      now: new Date('2026-11-29T10:00:00.000Z'),
      viewer: { name: 'Lena Hofer', role: 'Geschäftsführerin' },
      company: 'Alpenblick Software GmbH',
      question:
        'Was kostet das Angebot für <m-document-mention>{"documentName":"Donautal"}</m-document-mention>?',
      history: [
        { role: 'user', text: 'Hallo' },
        { role: 'assistant', text: 'Guten Tag, Frau Hofer.' },
      ],
      sources: SOURCES,
    });
    expect(messages[0]?.role).toBe('system');
    expect(messages[0]?.content).toContain('Sie-Form');
    expect(messages[0]?.content).toContain('Erfinde keine Zahlen');
    const user = messages.at(-1)?.content ?? '';
    expect(user).toContain('AUSZÜGE:');
    expect(user).toContain(
      '[1] Dokument „Angebot Donautal Logistik – Flottenmodul“'
    );
    expect(user).toContain('113.760 €');
    expect(user).toContain('FRAGE: Was kostet das Angebot für Donautal?');
    expect(user).not.toContain('macro_em');
    expect(
      messages.reduce((sum, message) => sum + message.content.length, 0)
    ).toBeLessThan(9000);
    expect(
      buildMessages({
        ...{
          locale: 'en' as const,
          now: new Date(),
          viewer: { name: 'Lena', role: 'CEO' },
          company: 'A',
          question: 'q',
          history: [],
          sources: [],
        },
      })[1]?.content
    ).toContain('(no matching excerpts)');
  });

  it('turns streamed citations into chips, even split across chunks', () => {
    const stream = new CitationStream(SOURCES);
    const out =
      [
        'Der Preis beträgt 113.760 € [',
        '1]. Der Kunde fragt nach Rabatt [2',
        '] und [9].',
      ]
        .map((chunk) => stream.push(chunk))
        .join('') + stream.flush();
    expect(out).toBe(
      `Der Preis beträgt 113.760 € ${SOURCES[0]!.chip}. Der Kunde fragt nach Rabatt ${SOURCES[1]!.chip} und.`
    );
    expect([...stream.cited]).toEqual([1, 2]);
    expect(sourcesLine('de', SOURCES, stream.cited)).toBe(
      `\n\n**Quellen:** ${SOURCES[0]!.chip} ${SOURCES[1]!.chip}`
    );
    expect(sourcesLine('en', SOURCES, new Set([2]))).toBe(
      `\n\n**Sources:** ${SOURCES[1]!.chip}`
    );
  });
});

describe('local provider pipeline', () => {
  it('streams retrieval, model tokens with citations and the sources line', async () => {
    const { answerLocally, acceptsTurn } = await import('./provider');
    const seen: { content: string }[][] = [];
    const engine: LocalEngine = {
      modelId: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
      async *generate(messages): AsyncIterable<GenerationChunk> {
        seen.push(messages);
        for (const text of [
          'Laut Angebot ',
          'kosten 120 Lizenzen ',
          '113.760 € [1',
          '].',
        ])
          yield { type: 'text', text };
        yield { type: 'usage', inputTokens: 900, outputTokens: 14 };
      },
      unload: async () => undefined,
    };
    const entry = (source: RagSource) => ({
      entry: {
        kind: source.kind,
        id: source.id,
        name: source.name,
        text: source.text,
        updatedAt: source.updatedAt ?? '',
        fileType: 'md',
      },
      score: 1,
      snippets: source.snippets,
    });
    const turn = {
      sessionId: 's1',
      prompt: 'Was kostet das Donautal-Angebot?',
      text: 'Was kostet das Donautal-Angebot?',
      mentions: [],
      intent: 'free-form',
      locale: 'de' as const,
      model: 'anthropic/claude-sonnet-5-5',
      history: [],
      store: undefined as never,
      viewerId: 'macro|lena.hofer@alpenblick.example',
      now: new Date('2026-11-29T10:00:00.000Z'),
      signal: new AbortController().signal,
      retrieve: (query: string) =>
        /donautal/i.test(query) ? [entry(SOURCES[0]!)] : [],
    };
    expect(acceptsTurn(turn)).toBe(true);
    expect(acceptsTurn({ intent: 'day-overview', model: 'anthropic/x' })).toBe(
      false
    );
    expect(
      acceptsTurn({
        intent: 'day-overview',
        model: 'local/qwen2.5-1.5b-instruct',
      })
    ).toBe(true);

    const beats = [];
    for await (const beat of answerLocally(
      turn as any,
      engine,
      'Qwen 2.5 1.5B'
    ))
      beats.push(beat);

    expect(beats[0]).toMatchObject({ kind: 'thought' });
    expect(String((beats[0] as { text: string }).text)).toContain(
      'Angebot Donautal Logistik'
    );
    const text = beats
      .filter((beat) => beat.kind === 'text')
      .map((beat) => (beat as { text: string }).text)
      .join('');
    expect(text).toContain('Laut Angebot kosten 120 Lizenzen 113.760 €');
    expect(text).toContain('<m-document-mention>');
    expect(text).toContain('**Quellen:**');
    expect(text).toContain('Lokal erzeugt mit Qwen 2.5 1.5B');
    expect(seen[0]?.at(-1)?.content).toContain('113.760 €');
  });

  it('fails without text so the prepared answer takes over', async () => {
    const { answerLocally } = await import('./provider');
    const engine: LocalEngine = {
      modelId: 'm',
      async *generate(): AsyncIterable<GenerationChunk> {},
      unload: async () => undefined,
    };
    const turn = {
      text: 'x',
      locale: 'en',
      history: [],
      viewerId: '',
      now: new Date(),
      signal: new AbortController().signal,
      retrieve: () => [],
    };
    const run = async () => {
      for await (const _beat of answerLocally(turn as any, engine, 'm')) {
        // drain
      }
    };
    await expect(run()).rejects.toThrow('no text');
  });

  it('gives up on a model that stays silent, before any beat', async () => {
    const { answerLocally } = await import('./provider');
    let interrupted = false;
    const engine: LocalEngine = {
      modelId: 'm',
      async *generate(_messages, signal): AsyncIterable<GenerationChunk> {
        await new Promise<void>((resolve) =>
          signal.addEventListener('abort', () => resolve())
        );
        interrupted = true;
      },
      unload: async () => undefined,
    };
    const turn = {
      text: 'x',
      locale: 'de',
      history: [],
      viewerId: '',
      now: new Date(),
      signal: new AbortController().signal,
      retrieve: () => [],
    };
    const beats: unknown[] = [];
    const run = async () => {
      for await (const beat of answerLocally(turn as any, engine, 'm', 30))
        beats.push(beat);
    };
    await expect(run()).rejects.toThrow('no answer within 30 ms');
    expect(beats).toEqual([]);
    expect(interrupted).toBe(true);
  });
});
