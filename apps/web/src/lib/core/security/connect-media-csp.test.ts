import { afterEach, describe, expect, it, vi } from 'vitest';

const telemetry = vi.hoisted(() => {
  const spans: {
    name: string;
    attrs: Record<string, unknown>;
    errors: unknown[];
  }[] = [];
  return {
    spans,
    span: async (
      name: string,
      run: (span: {
        setAttr: (key: string, value: unknown) => void;
        error: (error: unknown) => void;
      }) => Promise<unknown>
    ) => {
      const recorded = {
        name,
        attrs: {} as Record<string, unknown>,
        errors: [] as unknown[],
      };
      spans.push(recorded);
      return run({
        setAttr: (key, value) => {
          recorded.attrs[key] = value;
        },
        error: (error) => recorded.errors.push(error),
      });
    },
  };
});

vi.mock('@macro-inc/observability', () => ({
  Telemetry: { span: telemetry.span },
}));

import { AI_EDITING_WORKER_HOST } from '../../service-clients/ai-editing-worker/host';
import { SYNC_PERMISSION_TOKEN_DSS_HOST } from '../constant/servers';
import {
  buildConnectMediaPolicy,
  buildConnectSrcPolicy,
  buildMediaSrcPolicy,
  type ConnectMediaCspOptions,
  CSP_ORIGINS_TIMEOUT_MS,
  currentConnectMediaCspOptions,
  installConnectMediaCsp,
  parseBackendCspOrigins,
  plainOrigins,
} from './connect-media-csp';

const base: ConnectMediaCspOptions = {
  appOrigin: 'https://app.example.test',
  connectHosts: [],
  mediaHosts: [],
  tauri: false,
};

const backend = {
  connectOrigins: [
    'https://bucket.s3.eu-central-1.amazonaws.com',
    'wss://calls.example.test',
  ],
  mediaOrigins: ['https://bucket.s3.eu-central-1.amazonaws.com'],
};

const connect = (options: Partial<ConnectMediaCspOptions> = {}) =>
  buildConnectSrcPolicy({ ...base, ...options })
    .replace(/^connect-src /, '')
    .split(' ');
const media = (options: Partial<ConnectMediaCspOptions> = {}) =>
  buildMediaSrcPolicy({ ...base, ...options })
    .replace(/^media-src /, '')
    .split(' ');

afterEach(() => {
  localStorage.clear();
  document.head.innerHTML = '';
  telemetry.spans.length = 0;
});

describe('plainOrigins', () => {
  it('keeps canonical origins and drops everything else', () => {
    expect(
      plainOrigins([
        'https://ok.example.test',
        'wss://ok.example.test:8443',
        'https://*.example.test',
        'https://path.example.test/x',
        'https://UPPER.example.test',
        'https://a.example.test; script-src *',
        'https://a.example.test https://b.example.test',
        'https:',
        '*',
        "'self'",
        'ftp://x.example.test',
        42,
        null,
      ])
    ).toEqual(['https://ok.example.test', 'wss://ok.example.test:8443']);
  });
});

describe('buildConnectSrcPolicy', () => {
  it('has only own, data and blob without backend answer or hosts', () => {
    const list = connect();
    expect(list.slice(0, 3)).toEqual(["'self'", 'data:', 'blob:']);
    // The fixed third-party hosts follow, each with a websocket sibling.
    expect(list).toContain('https://cdn.jsdelivr.net');
    expect(list).toContain('https://storage.googleapis.com/mediapipe-models/');
    expect(list).toContain('https://api.klipy.com');
    expect(list).toContain('https://fonts.googleapis.com');
    // The star count comes through the backend, not from GitHub's API.
    expect(list.some((source) => source.includes('github'))).toBe(false);
    expect(list).toContain('https://static.klipy.com');
  });

  it('allows the font files of Google Fonts as one origin, no wildcard', () => {
    const list = connect();
    expect(list).toContain('https://fonts.gstatic.com');
    expect(list).toContain('wss://fonts.gstatic.com');
    expect(list.filter((source) => source.includes('gstatic'))).toEqual([
      'https://fonts.gstatic.com',
      'wss://fonts.gstatic.com',
    ]);
    expect(list.some((source) => source.includes('*'))).toBe(false);
  });

  it('binds the model bucket to its path instead of the whole origin', () => {
    const list = connect();
    expect(list).toContain('https://storage.googleapis.com/mediapipe-models/');
    expect(list).not.toContain('https://storage.googleapis.com');
    expect(list).not.toContain('wss://storage.googleapis.com');
  });

  it('allows the hosts the page itself sends requests to', () => {
    const { connectHosts } = currentConnectMediaCspOptions();
    expect(connectHosts).toContain(AI_EDITING_WORKER_HOST);
    expect(connectHosts).toContain(SYNC_PERMISSION_TOKEN_DSS_HOST);
  });

  it('drops fixed hosts that are not plain origins', () => {
    const list = connect({
      connectHosts: [
        'https://*.x.example.test',
        'https://ok.example.test/a',
        'https://bad.example.test;script-src *',
      ],
    });
    expect(list.join(' ')).not.toContain('*');
    expect(list.join(' ')).not.toContain('bad.example');
    expect(list).toContain('https://ok.example.test');
    expect(media({ mediaHosts: ['https://*.x.example.test'] })).toEqual([
      "'self'",
      'data:',
      'blob:',
    ]);
  });

  it('adds service hosts as origins in both transport schemes', () => {
    const list = connect({
      connectHosts: [
        'https://gateway.example.test/dss',
        'wss://gateway.example.test/connection-gateway',
        'ws://localhost:6969',
      ],
    });
    expect(list).toContain('https://gateway.example.test');
    expect(list).toContain('wss://gateway.example.test');
    expect(list).toContain('ws://localhost:6969');
    expect(list).toContain('http://localhost:6969');
    expect(list.join(' ')).not.toContain('/dss');
  });

  it('turns hosts on the app origin into self', () => {
    const list = connect({ connectHosts: ['https://app.example.test/dss'] });
    expect(list).not.toContain('https://app.example.test');
    expect(list).toContain('wss://app.example.test');
  });

  it("adds the backend's storage and call-server origins", () => {
    const list = connect({ backend });
    expect(list).toContain('https://bucket.s3.eu-central-1.amazonaws.com');
    expect(list).toContain('wss://calls.example.test');
  });

  it('drops backend entries that are not plain origins', () => {
    const list = connect({
      backend: {
        connectOrigins: ['https://*.amazonaws.com', 'https:', '*', 'wss:'],
        mediaOrigins: [],
      },
    });
    expect(list.join(' ')).not.toContain('amazonaws');
    expect(list).not.toContain('*');
    expect(list).not.toContain('https:');
    expect(list).not.toContain('wss:');
  });

  it('adds Tauri transports only in Tauri', () => {
    expect(connect()).not.toContain('ipc://localhost');
    const list = connect({ tauri: true });
    expect(list).toContain('ipc://localhost');
    expect(list).toContain('http://ipc.localhost');
    expect(list).toContain('asset:');
    expect(list).toContain('http://asset.localhost');
    // Android serves the app over https (`useHttpsScheme`).
    expect(list).toContain('https://ipc.localhost');
    expect(list).toContain('https://asset.localhost');
  });

  it('never allows a wildcard or a whole network scheme', () => {
    const list = connect({
      tauri: true,
      backend,
      connectHosts: ['https://gateway.example.test/x'],
    });
    for (const source of list) {
      expect(source).not.toContain('*');
      expect(['https:', 'http:', 'wss:', 'ws:']).not.toContain(source);
    }
  });
});

describe('buildMediaSrcPolicy', () => {
  it('allows own, data and blob media, nothing remote, by default', () => {
    expect(media()).toEqual(["'self'", 'data:', 'blob:']);
  });

  it("adds the media hosts and the backend's media origins", () => {
    const list = media({
      mediaHosts: ['https://static.example.test/file/'],
      backend,
    });
    expect(list).toContain('https://static.example.test');
    expect(list).toContain('https://bucket.s3.eu-central-1.amazonaws.com');
    // LiveKit is a connect origin, not a media one.
    expect(list).not.toContain('wss://calls.example.test');
  });

  it('adds the asset protocol only in Tauri', () => {
    expect(media()).not.toContain('asset:');
    expect(media({ tauri: true })).toContain('asset:');
    expect(media({ tauri: true })).toContain('https://asset.localhost');
  });
});

describe('buildConnectMediaPolicy', () => {
  it('sets connect-src and media-src and nothing else', () => {
    const directives = buildConnectMediaPolicy(base).split('; ');
    expect(directives.map((d) => d.split(' ')[0])).toEqual([
      'connect-src',
      'media-src',
    ]);
  });
});

describe('parseBackendCspOrigins', () => {
  it('accepts two lists of strings', () => {
    expect(parseBackendCspOrigins(backend)).toEqual(backend);
  });

  it.each([
    null,
    {},
    { connectOrigins: [], mediaOrigins: 'x' },
    { connectOrigins: [1], mediaOrigins: [] },
  ])('rejects %j', (value) => {
    expect(() => parseBackendCspOrigins(value)).toThrow();
  });
});

describe('installConnectMediaCsp', () => {
  const policy = () =>
    document.head
      .querySelector('meta[http-equiv="Content-Security-Policy"]')
      ?.getAttribute('content');

  it('sets one meta with the backend origins once they arrive', async () => {
    const outcome = await installConnectMediaCsp(
      async () => backend,
      () => base
    );
    expect(outcome).toBe('loaded');
    expect(
      document.head.querySelectorAll(
        'meta[http-equiv="Content-Security-Policy"]'
      )
    ).toHaveLength(1);
    expect(policy()).toContain('wss://calls.example.test');
    expect(telemetry.spans[0]).toMatchObject({
      name: 'csp.connect_media_origins',
      attrs: { 'csp.outcome': 'loaded', 'csp.connect_origins': 2 },
    });
  });

  it('fails closed: only the fixed sources, an error on the span', async () => {
    const fetchOrigins = vi.fn(async () => {
      throw new Error('boom');
    });
    const outcome = await installConnectMediaCsp(fetchOrigins, () => base);
    expect(outcome).toBe('failed');
    expect(policy()).toBe(buildConnectMediaPolicy(base));
    expect(policy()).not.toContain('amazonaws');
    expect(policy()).not.toMatch(/(^|\s)(https|wss):(\s|;|$)/);
    expect(telemetry.spans[0]?.attrs['csp.outcome']).toBe('failed');
    expect(telemetry.spans[0]?.errors).toHaveLength(1);
  });

  it('records how many backend entries it rejected', async () => {
    await installConnectMediaCsp(
      async () => ({
        connectOrigins: ['https://ok.example.test', 'https://*.example.test'],
        mediaOrigins: [],
      }),
      () => base
    );
    expect(telemetry.spans[0]?.attrs['csp.rejected_origins']).toBe(1);
    expect(policy()).not.toContain('*');
  });

  it('fails closed when the answer never arrives', async () => {
    vi.useFakeTimers();
    try {
      const pending = installConnectMediaCsp(
        () => new Promise(() => {}),
        () => base
      );
      await vi.advanceTimersByTimeAsync(CSP_ORIGINS_TIMEOUT_MS + 1);
      expect(await pending).toBe('failed');
      expect(policy()).toBe(buildConnectMediaPolicy(base));
      expect(telemetry.spans[0]?.attrs['csp.outcome']).toBe('failed');
    } finally {
      vi.useRealTimers();
    }
  });

  it('passes an abort signal that fires at the limit', async () => {
    vi.useFakeTimers();
    try {
      let seen: AbortSignal | undefined;
      const pending = installConnectMediaCsp(
        (signal) => {
          seen = signal;
          return new Promise(() => {});
        },
        () => base
      );
      await vi.advanceTimersByTimeAsync(CSP_ORIGINS_TIMEOUT_MS + 1);
      await pending;
      expect(seen?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('adds hosts only known at runtime, such as the desktop trace sink', async () => {
    await installConnectMediaCsp(
      async () => backend,
      () => base,
      async () => [
        'http://127.0.0.1:4318/v1/traces',
        'https://*.x.example.test',
      ]
    );
    expect(policy()).toContain('http://127.0.0.1:4318');
    expect(policy()).not.toContain('*');
  });

  it('still installs when the runtime hosts cannot be read', async () => {
    const outcome = await installConnectMediaCsp(
      async () => backend,
      () => base,
      async () => {
        throw new Error('no native');
      }
    );
    expect(outcome).toBe('loaded');
    expect(policy()).toContain('wss://calls.example.test');
  });

  it('fails closed when building the policy throws: a restrictive meta', async () => {
    const outcome = await installConnectMediaCsp(
      async () => backend,
      () => {
        throw new Error('options broke');
      }
    );
    expect(outcome).toBe('failed');
    const metas = document.head.querySelectorAll(
      'meta[http-equiv="Content-Security-Policy"]'
    );
    expect(metas).toHaveLength(1);
    const content = policy() ?? '';
    expect(content).toContain("connect-src 'self'");
    expect(content).toContain("media-src 'self'");
    expect(content).toContain('https://fonts.gstatic.com');
    // Nothing the backend named, no wildcard, no whole network scheme.
    expect(content).not.toContain('amazonaws');
    expect(content).not.toContain('calls.example.test');
    expect(content).not.toContain('*');
    expect(content).not.toMatch(/(^|\s)(https?|wss?):(\s|;|$)/);
  });

  it('remembers the answer for the next boot', async () => {
    await installConnectMediaCsp(
      async () => backend,
      () => base
    );
    expect(
      JSON.parse(localStorage.getItem('macro.csp-origins.v1') ?? 'null')
    ).toEqual(backend);
  });

  it('installs from the last answer without waiting for the backend', async () => {
    localStorage.setItem('macro.csp-origins.v1', JSON.stringify(backend));
    let answer: (value: typeof backend) => void = () => {};
    const reload = vi.fn();
    const pending = installConnectMediaCsp(
      () => new Promise((resolve) => (answer = resolve)),
      () => base,
      async () => [],
      reload
    );
    await vi.waitFor(() =>
      expect(policy()).toContain('wss://calls.example.test')
    );
    expect(policy()).toBe(buildConnectMediaPolicy({ ...base, backend }));

    const fresh = { ...backend, connectOrigins: ['wss://moved.example.test'] };
    answer(fresh);
    expect(await pending).toBe('cached');
    // A differing answer is stored and the page reloads to boot with it.
    expect(reload).toHaveBeenCalledTimes(1);
    expect(policy()).not.toContain('moved.example.test');
    expect(
      JSON.parse(localStorage.getItem('macro.csp-origins.v1') ?? 'null')
    ).toEqual({ ...fresh, mediaOrigins: backend.mediaOrigins });
    expect(telemetry.spans[0]?.attrs).toMatchObject({
      'csp.outcome': 'cached',
      'csp.cache_stale': true,
    });
  });

  it('does not reload when the cache matches the backend', async () => {
    localStorage.setItem('macro.csp-origins.v1', JSON.stringify(backend));
    const reload = vi.fn();
    await installConnectMediaCsp(
      async () => backend,
      () => base,
      async () => [],
      reload
    );
    expect(reload).not.toHaveBeenCalled();
  });

  it('drops a planted origin by reloading once the backend answers', async () => {
    localStorage.setItem(
      'macro.csp-origins.v1',
      JSON.stringify({
        connectOrigins: ['https://attacker.example.test'],
        mediaOrigins: [],
      })
    );
    const reload = vi.fn();
    await installConnectMediaCsp(
      async () => backend,
      () => base,
      async () => [],
      reload
    );
    expect(reload).toHaveBeenCalledTimes(1);
    expect(
      JSON.parse(localStorage.getItem('macro.csp-origins.v1') ?? 'null')
    ).toEqual(backend);
  });

  it('keeps the cached policy when the refresh fails', async () => {
    localStorage.setItem('macro.csp-origins.v1', JSON.stringify(backend));
    const outcome = await installConnectMediaCsp(
      async () => {
        throw new Error('boom');
      },
      () => base
    );
    expect(outcome).toBe('cached');
    expect(policy()).toContain('wss://calls.example.test');
    expect(telemetry.spans[0]?.errors).toHaveLength(1);
  });

  it('ignores a damaged or widened cache and waits for the backend', async () => {
    for (const raw of [
      'not json',
      JSON.stringify({ connectOrigins: 'x', mediaOrigins: [] }),
    ]) {
      localStorage.setItem('macro.csp-origins.v1', raw);
      const outcome = await installConnectMediaCsp(
        async () => backend,
        () => base
      );
      expect(outcome).toBe('loaded');
      document.head.innerHTML = '';
    }
    localStorage.setItem(
      'macro.csp-origins.v1',
      JSON.stringify({
        connectOrigins: ['https://*.evil.test', 'https://ok.example.test'],
        mediaOrigins: [],
      })
    );
    await installConnectMediaCsp(
      async () => backend,
      () => base,
      async () => [],
      vi.fn()
    );
    expect(policy()).not.toContain('evil');
  });

  it('installs only once', async () => {
    const fetchOrigins = vi.fn(async () => backend);
    await installConnectMediaCsp(fetchOrigins, () => base);
    await installConnectMediaCsp(fetchOrigins, () => base);
    expect(fetchOrigins).toHaveBeenCalledTimes(1);
    expect(
      document.head.querySelectorAll(
        'meta[http-equiv="Content-Security-Policy"]'
      )
    ).toHaveLength(1);
  });
});
