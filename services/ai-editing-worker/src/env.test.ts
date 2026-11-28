import { expect, test, vi } from 'vitest';
import type { Bindings } from './env';

test.each([
  [undefined, ''],
  ['', ''],
  [' ', ''],
  ['unused-cerebras-key', ''],
  ['local-cerebras-key', ''],
  ['test-cerebras-key', 'test-cerebras-key'],
])(
  'validates worker bindings with Cerebras key %s',
  async (cerebrasKey, expected) => {
    vi.resetModules();
    const { getEnv } = await import('./env');
    const bindings: Bindings = {
      ENVIRONMENT: undefined,
      OTEL_EXPORTER_OTLP_ENDPOINT: undefined,
      DD_API_KEY: undefined,
      CANVAS_BROWSER_URL: undefined,
      CANVAS_RENDER_URL: undefined,
      ANTHROPIC_API_KEY: 'test-anthropic-key',
      ANTHROPIC_BASE_URL: undefined,
      CEREBRAS_API_KEY: cerebrasKey,
      OPENAI_API_KEY: 'test-openai-key',
      OPENAI_BASE_URL: undefined,
      GOOGLE_GENERATIVE_AI_API_KEY: undefined,
      SYNC_WS_BASE: 'ws://localhost:8787',
      TRACES_DB: undefined,
      TRACE_ADMIN_KEY: undefined,
      INTERNAL_API_KEY: undefined,
      EDIT_MODELS_OVERRIDE: undefined,
    };

    expect(getEnv(bindings).CEREBRAS_API_KEY).toBe(expected);
  }
);
