import { wrapLanguageModel } from 'ai';

type ProviderModel = Parameters<typeof wrapLanguageModel>[0]['model'];

/**
 * Claude Sonnet 5.5, Opus 5.5 and Fable reject two settings the edit agents
 * send on every call:
 *   - `thinking: { type: 'disabled' }` (400; thinking cannot be switched off)
 *   - a forced tool choice (`any` / `tool`, which `toolChoice: 'required'`
 *     maps to) (400)
 *
 * This wraps such models so those calls become adaptive thinking at low effort
 * and `auto` tool choice. Every other model passes through unchanged; Haiku 5.5
 * accepts both settings as sent.
 */
const NEEDS_COMPAT = /claude-(sonnet-5-5|opus-5-5|fable-5)/;

export function withClaude5Compat(model: ProviderModel): ProviderModel {
  if (!NEEDS_COMPAT.test(model.modelId)) return model;
  return wrapLanguageModel({
    model,
    middleware: {
      specificationVersion: 'v3',
      transformParams: async ({ params }) => {
        const anthropic = {
          ...(params.providerOptions?.anthropic ?? {}),
        } as Record<string, unknown>;
        const thinking = anthropic.thinking as { type?: string } | undefined;
        if (thinking === undefined || thinking.type === 'disabled') {
          anthropic.thinking = { type: 'adaptive' };
          anthropic.effort ??= 'low';
        }
        const forced =
          params.toolChoice?.type === 'required' ||
          params.toolChoice?.type === 'tool';
        return {
          ...params,
          providerOptions: {
            ...params.providerOptions,
            anthropic: anthropic as never,
          },
          ...(forced ? { toolChoice: { type: 'auto' as const } } : {}),
        };
      },
    },
  });
}
