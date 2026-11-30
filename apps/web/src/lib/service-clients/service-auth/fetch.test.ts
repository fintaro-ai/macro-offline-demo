/**
 * @vitest-environment jsdom
 */

import { err, type Ok, ok } from 'neverthrow';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const macroApiToken = vi.fn();
const clearStoredAuthTokens = vi.fn();

vi.mock('./client', () => ({
  authServiceClient: { macroApiToken },
  clearStoredAuthTokens,
  getExpiresAt: (token: string) => {
    try {
      const payload: unknown = JSON.parse(atob(token.split('.')[1]));
      if (
        typeof payload !== 'object' ||
        payload === null ||
        !('exp' in payload)
      ) {
        return 0;
      }

      const expValue = payload.exp;
      if (typeof expValue !== 'number' && typeof expValue !== 'string') {
        return 0;
      }

      const exp = Number(expValue) * 1000;
      return Number.isFinite(exp) ? exp : 0;
    } catch {
      return 0;
    }
  },
}));

function jwt(exp: unknown) {
  const payload = btoa(JSON.stringify({ exp }));
  return `header.${payload}.signature`;
}

describe('getMacroApiToken', () => {
  beforeEach(() => {
    vi.resetModules();
    macroApiToken.mockReset();
  });

  test('reuses an unexpired cached token', async () => {
    const token = jwt(Math.floor(Date.now() / 1000) + 3600);
    macroApiToken.mockResolvedValue(ok({ macro_api_token: token }));
    const { getMacroApiToken } = await import('./fetch');

    await expect(getMacroApiToken()).resolves.toBe(token);
    await expect(getMacroApiToken()).resolves.toBe(token);

    expect(macroApiToken).toHaveBeenCalledTimes(1);
  });

  test('refreshes an expired cached token', async () => {
    const expired = jwt(Math.floor(Date.now() / 1000) - 60);
    const fresh = jwt(Math.floor(Date.now() / 1000) + 3600);
    macroApiToken
      .mockResolvedValueOnce(ok({ macro_api_token: expired }))
      .mockResolvedValueOnce(ok({ macro_api_token: fresh }));
    const { getMacroApiToken } = await import('./fetch');

    await expect(getMacroApiToken()).resolves.toBe(expired);
    await expect(getMacroApiToken()).resolves.toBe(fresh);

    expect(macroApiToken).toHaveBeenCalledTimes(2);
  });

  test('refreshes a cached token with a non-scalar exp', async () => {
    const malformed = jwt([Math.floor(Date.now() / 1000) + 3600]);
    const fresh = jwt(Math.floor(Date.now() / 1000) + 3600);
    macroApiToken
      .mockResolvedValueOnce(ok({ macro_api_token: malformed }))
      .mockResolvedValueOnce(ok({ macro_api_token: fresh }));
    const { getMacroApiToken } = await import('./fetch');

    await expect(getMacroApiToken()).resolves.toBe(malformed);
    await expect(getMacroApiToken()).resolves.toBe(fresh);

    expect(macroApiToken).toHaveBeenCalledTimes(2);
  });

  test('deduplicates concurrent requests when the cache is empty', async () => {
    const token = jwt(Math.floor(Date.now() / 1000) + 3600);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    macroApiToken.mockImplementation(async () => {
      await gate;
      return ok({ macro_api_token: token });
    });
    const { getMacroApiToken } = await import('./fetch');

    const first = getMacroApiToken();
    const second = getMacroApiToken();

    expect(macroApiToken).toHaveBeenCalledTimes(1);
    release();
    await expect(Promise.all([first, second])).resolves.toEqual([token, token]);
  });

  test('deduplicates concurrent refreshes of an expired cached token', async () => {
    const expired = jwt(Math.floor(Date.now() / 1000) - 60);
    const fresh = jwt(Math.floor(Date.now() / 1000) + 3600);
    macroApiToken.mockResolvedValueOnce(ok({ macro_api_token: expired }));
    const { getMacroApiToken } = await import('./fetch');

    await expect(getMacroApiToken()).resolves.toBe(expired);

    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    macroApiToken.mockImplementationOnce(async () => {
      await gate;
      return ok({ macro_api_token: fresh });
    });

    const first = getMacroApiToken();
    const second = getMacroApiToken();

    await Promise.resolve();
    expect(macroApiToken).toHaveBeenCalledTimes(2);
    release();
    await expect(Promise.all([first, second])).resolves.toEqual([fresh, fresh]);
  });

  test('replacement login discards a cached token and fences an old token request', async () => {
    const old = jwt(Math.floor(Date.now() / 1000) + 3600);
    const next = jwt(Math.floor(Date.now() / 1000) + 7200);
    const held =
      Promise.withResolvers<Ok<{ macro_api_token: string }, unknown>>();
    macroApiToken
      .mockReturnValueOnce(held.promise)
      .mockResolvedValueOnce(ok({ macro_api_token: next }));
    const { getMacroApiToken, resetMacroApiToken } = await import('./fetch');
    const obsolete = getMacroApiToken();
    const rejected = expect(obsolete).rejects.toThrow(
      'Authentication session changed'
    );
    resetMacroApiToken();
    await expect(getMacroApiToken()).resolves.toBe(next);
    held.resolve(ok({ macro_api_token: old }));
    await rejected;
    await expect(getMacroApiToken()).resolves.toBe(next);
    expect(macroApiToken).toHaveBeenCalledTimes(2);
    resetMacroApiToken();
    macroApiToken.mockResolvedValueOnce(ok({ macro_api_token: old }));
    await expect(getMacroApiToken()).resolves.toBe(old);
    expect(macroApiToken).toHaveBeenCalledTimes(3);
  });

  test('does not dispatch an authenticated request after its token generation changes', async () => {
    const held =
      Promise.withResolvers<Ok<{ macro_api_token: string }, unknown>>();
    macroApiToken.mockReturnValueOnce(held.promise);
    const nativeFetch = vi.spyOn(globalThis, 'fetch');
    const { fetchWithAuth, resetMacroApiToken } = await import('./fetch');
    const pending = fetchWithAuth('/user/get_names_with_email', {
      method: 'POST',
    });
    const rejected = expect(pending).rejects.toThrow(
      'Authentication session changed'
    );
    resetMacroApiToken();
    held.resolve(
      ok({ macro_api_token: jwt(Math.floor(Date.now() / 1000) + 3600) })
    );
    await rejected;
    expect(nativeFetch).not.toHaveBeenCalled();
    nativeFetch.mockRestore();
  });

  test('rejects an authenticated response that lands after session replacement', async () => {
    macroApiToken.mockResolvedValue(
      ok({ macro_api_token: jwt(Math.floor(Date.now() / 1000) + 3600) })
    );
    const entered = Promise.withResolvers<void>();
    const response = Promise.withResolvers<Response>();
    const nativeFetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementationOnce(() => {
        entered.resolve();
        return response.promise;
      });
    try {
      const { fetchWithAuth, resetMacroApiToken } = await import('./fetch');
      const pending = fetchWithAuth('/user/name');
      const rejected = expect(pending).rejects.toThrow(
        'Authentication session changed'
      );
      await entered.promise;
      resetMacroApiToken();
      response.resolve(
        new Response(JSON.stringify({ first_name: 'Old private name' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );
      await rejected;
    } finally {
      nativeFetch.mockRestore();
    }
  });

  test('does not permanently cache a rejected token request', async () => {
    const fresh = jwt(Math.floor(Date.now() / 1000) + 3600);
    macroApiToken
      .mockResolvedValueOnce(
        err([{ code: 'UNAUTHORIZED' as const, message: 'Unauthorized access' }])
      )
      .mockResolvedValueOnce(ok({ macro_api_token: fresh }));
    const { getMacroApiToken } = await import('./fetch');

    await expect(getMacroApiToken()).rejects.toBeDefined();
    await expect(getMacroApiToken()).resolves.toBe(fresh);

    expect(macroApiToken).toHaveBeenCalledTimes(2);
  });
});

describe('shared direct-session bearer cache boundaries', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.cookie = 'macro-auth-next=; path=/; max-age=0';
    document.cookie = '__Host-macro_session_epoch=; path=/; Secure; max-age=0';
    document.cookie = '__Host-macro_session_ending=; path=/; Secure; max-age=0';
  });

  test('a new shared epoch replaces a cached bearer without waiting for cookie refresh', async () => {
    vi.resetModules();
    macroApiToken.mockReset();
    clearStoredAuthTokens.mockReset();
    const old = jwt(Math.floor(Date.now() / 1000) + 3600);
    const fresh = jwt(Math.floor(Date.now() / 1000) + 7200);
    macroApiToken
      .mockResolvedValueOnce(ok({ macro_api_token: old }))
      .mockResolvedValueOnce(ok({ macro_api_token: fresh }));
    const session = await import('./fetch');
    clearStoredAuthTokens.mockImplementation(session.resetMacroApiToken);
    await expect(session.getMacroApiToken()).resolves.toBe(old);
    vi.stubGlobal('location', { origin: 'https://macro-test.servas.ai' });
    vi.stubGlobal('document', {
      cookie:
        'macro-auth-next=1; __Host-macro_session_epoch=11111111-1111-4111-8111-111111111111',
    });
    await expect(session.getMacroApiToken()).resolves.toBe(fresh);
    expect(clearStoredAuthTokens).toHaveBeenCalledOnce();
    expect(macroApiToken).toHaveBeenCalledTimes(2);
  });

  test('a shared logout prevents returning a cached bearer', async () => {
    vi.resetModules();
    macroApiToken.mockReset();
    clearStoredAuthTokens.mockReset();
    vi.stubGlobal('location', { origin: 'https://macro-test.servas.ai' });
    vi.stubGlobal('document', {
      cookie:
        'macro-auth-next=1; __Host-macro_session_epoch=11111111-1111-4111-8111-111111111111',
    });
    const session = await import('./fetch');
    clearStoredAuthTokens.mockImplementation(session.resetMacroApiToken);
    macroApiToken.mockResolvedValue(
      ok({ macro_api_token: jwt(Math.floor(Date.now() / 1000) + 3600) })
    );
    await session.getMacroApiToken();
    document.cookie =
      'macro-auth-next=1; __Host-macro_session_epoch=22222222-2222-4222-8222-222222222222; __Host-macro_session_ending=1';
    await expect(session.getMacroApiToken()).rejects.toThrow(
      'Authentication session ended'
    );
    expect(macroApiToken).toHaveBeenCalledOnce();
  });
});
