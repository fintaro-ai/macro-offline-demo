import { describe, expect, test } from 'bun:test';
import { Macro } from './macro';
import type { MacroClient } from './utils/client';

describe('cspOrigins', () => {
  test('returns the connect and media origins of the storage service', async () => {
    const origins = {
      connectOrigins: [
        'https://docs.s3.us-east-1.amazonaws.com',
        'wss://lk.example.com',
      ],
      mediaOrigins: ['https://docs.s3.us-east-1.amazonaws.com'],
    };
    const client = {
      storage: { getCspOrigins: async () => ({ data: origins }) },
    } as unknown as MacroClient;
    const macro = Object.assign(Object.create(Macro.prototype), {
      _client: client,
    }) as Macro;

    expect(await macro.cspOrigins()).toEqual(origins);
  });
});
