import { expect, test, vi } from 'vitest';
import type { Env } from '../env';
import { buildModels } from './edit';

vi.mock('../sandbox', () => ({ runInSandbox: vi.fn() }));

const env = {
  ANTHROPIC_API_KEY: 'test-anthropic-key',
  ANTHROPIC_BASE_URL: '',
  CEREBRAS_API_KEY: '',
  OPENAI_API_KEY: 'test-openai-key',
  OPENAI_BASE_URL: '',
  GOOGLE_GENERATIVE_AI_API_KEY: '',
  SYNC_WS_BASE: 'ws://localhost:8787',
  TRACE_ADMIN_KEY: '',
  INTERNAL_API_KEY: '',
  EDIT_MODELS_OVERRIDE: '',
} satisfies Env;

test('uses the next edit model when Cerebras is unconfigured', () => {
  const models = buildModels(
    env,
    {
      fast: [
        { provider: 'cerebras', model: 'gpt-oss-120b' },
        { provider: 'anthropic', model: 'claude-haiku-5-5' },
      ],
    },
    'fast'
  );

  expect(models.fast).toMatchObject({ modelId: 'claude-haiku-5-5' });
});

test('reports an unconfigured provider for a Cerebras-only edit', () => {
  expect(() =>
    buildModels(
      env,
      { fast: [{ provider: 'cerebras', model: 'gpt-oss-120b' }] },
      'fast'
    )
  ).toThrow('CEREBRAS_API_KEY is not set');
});
