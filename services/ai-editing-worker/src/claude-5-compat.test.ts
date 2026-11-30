import { MockLanguageModelV3 } from 'ai/test';
import { describe, expect, it } from 'vitest';
import { withClaude5Compat } from './claude-5-compat';

function capture(modelId: string) {
  const calls: unknown[] = [];
  const model = new MockLanguageModelV3({
    modelId,
    doGenerate: async (params) => {
      calls.push(params);
      return {
        content: [{ type: 'text', text: 'ok' }],
        finishReason: { unified: 'stop', raw: 'stop' },
        usage: {
          inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 1, text: 1, reasoning: 0 },
        },
        warnings: [],
      };
    },
  });
  return { model: withClaude5Compat(model), calls };
}

const params = {
  prompt: [],
  toolChoice: { type: 'required' as const },
  providerOptions: { anthropic: { thinking: { type: 'disabled' } } },
};

describe('withClaude5Compat', () => {
  it('rewrites disabled thinking and forced tool choice for Sonnet 5.5', async () => {
    const { model, calls } = capture('claude-sonnet-5-5');
    await model.doGenerate(params as never);
    expect(calls[0]).toMatchObject({
      toolChoice: { type: 'auto' },
      providerOptions: {
        anthropic: { thinking: { type: 'adaptive' }, effort: 'low' },
      },
    });
  });

  it('leaves Haiku 5.5 untouched', async () => {
    const { model, calls } = capture('claude-haiku-5-5');
    await model.doGenerate(params as never);
    expect(calls[0]).toMatchObject(params);
  });
});
