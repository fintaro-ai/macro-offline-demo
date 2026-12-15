import { describe, expect, test } from 'bun:test';
import { loadConfig } from '../src/config';

const LOCAL = {
  ENVIRONMENT: 'local',
  MACRO_API_URL: 'http://localhost:8090',
  DATABASE_PATH: ':memory:',
};

const PROD = {
  ENVIRONMENT: 'prod',
  MACRO_API_URL: 'https://gateway.example.test',
  DATABASE_PATH: '/data/workspace.sqlite',
  OTEL_DEPLOYMENT_ENVIRONMENT: 'prod',
};

describe('loadConfig', () => {
  test('local: defaults for port and trace environment, http allowed', () => {
    const config = loadConfig(LOCAL);
    expect(config.PORT).toBe(8080);
    expect(config.OTEL_DEPLOYMENT_ENVIRONMENT).toBe('local');
  });

  test('a production config with https and tokens loads', () => {
    const config = loadConfig({
      ...PROD,
      BRAIN_API_URL: 'https://brain.example.test',
      BRAIN_API_TOKEN: 'secret',
    });
    expect(config.BRAIN_API_URL).toBe('https://brain.example.test');
  });

  test('fails naming each missing or invalid value', () => {
    const cases: [Record<string, string>, string][] = [
      [{ ...LOCAL, MACRO_API_URL: '' }, 'MACRO_API_URL'],
      [{ ...LOCAL, DATABASE_PATH: '' }, 'DATABASE_PATH'],
      [{ ...LOCAL, ENVIRONMENT: 'staging' }, 'ENVIRONMENT'],
      [{ ...LOCAL, PORT: 'neunzig' }, 'PORT'],
      [
        { ...LOCAL, PAPERCLIP_API_URL: 'http://localhost:9000' },
        'PAPERCLIP_API_TOKEN',
      ],
      [
        { ...PROD, MACRO_API_URL: 'http://gateway.example.test' },
        'MACRO_API_URL',
      ],
      [
        {
          ...PROD,
          SANDBOX_API_URL: 'http://s.example.test',
          SANDBOX_API_TOKEN: 't',
        },
        'SANDBOX_API_URL',
      ],
      [
        { ...PROD, OTEL_DEPLOYMENT_ENVIRONMENT: '' },
        'OTEL_DEPLOYMENT_ENVIRONMENT',
      ],
    ];
    for (const [env, variable] of cases) {
      expect(() => loadConfig(env)).toThrow(variable);
    }
  });

  test('a missing environment is an error, not a default', () => {
    const { ENVIRONMENT: _omitted, ...rest } = LOCAL;
    expect(() => loadConfig(rest)).toThrow('ENVIRONMENT');
  });
});
