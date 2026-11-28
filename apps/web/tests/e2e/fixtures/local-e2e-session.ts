import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import {
  type APIRequestContext,
  type APIResponse,
  type FullConfig,
  request,
} from '@playwright/test';
import type { AcceptWorkspaceTerms } from '../../../src/lib/service-clients/service-auth/generated/schemas/acceptWorkspaceTerms';
import type { WorkspaceTermsStatus } from '../../../src/lib/service-clients/service-auth/generated/schemas/workspaceTermsStatus';
import { localE2ESeed } from './local-e2e-seed';

function requireStatus(response: APIResponse, expected: number, step: string) {
  if (response.status() !== expected) {
    throw new Error(`Local E2E ${step} failed (HTTP ${response.status()})`);
  }
}

async function acceptTestWorkspaceTerms(
  api: APIRequestContext,
  expectedUserId: string
): Promise<void> {
  const status = await api.get('/auth/user/terms');
  requireStatus(status, 200, 'terms status');
  const terms = (await status.json()) as WorkspaceTermsStatus;
  if (terms.userId !== expectedUserId) {
    throw new Error('Local E2E terms status does not match the test account');
  }
  if (terms.accepted) return;
  if (!terms.textVersion) {
    throw new Error('Local E2E did not receive a version for required terms');
  }

  const data: AcceptWorkspaceTerms = {
    expectedUserId,
    textVersion: terms.textVersion,
    appVersion: 'local-e2e',
    client: 'web',
    source: 'dialog',
  };
  const recorded = await api.post('/auth/user/terms', { data });
  requireStatus(recorded, 200, 'terms acceptance');
  const acceptance = (await recorded.json()) as WorkspaceTermsStatus;
  if (
    !acceptance.accepted ||
    acceptance.userId !== expectedUserId ||
    acceptance.textVersion !== terms.textVersion
  ) {
    throw new Error('Local E2E terms acceptance was not recorded');
  }
}

export default async function setupLocalSession(config: FullConfig) {
  const backend = process.env.LOCAL_E2E_BACKEND_ORIGIN;
  const project = config.projects.find(({ name }) => name === 'local-chromium');
  const { baseURL, storageState } = project?.use ?? {};
  if (!backend || !baseURL || typeof storageState !== 'string') {
    throw new Error('Local E2E needs its backend, frontend and session path');
  }
  const origin = new URL(backend);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)) {
    throw new Error('Local E2E session setup requires a loopback backend');
  }

  const api = await request.newContext({
    baseURL: origin.origin,
    ignoreHTTPSErrors: true,
    maxRedirects: 0,
  });
  const { email, user_id: userId } = localE2ESeed.user;
  try {
    // LOCAL_JWT still drives API-token clients. Terms require a separate
    // personal session, which the local passwordless flow writes as cookies.
    const login = await api.post('/auth/login/passwordless', {
      data: { email, redirect_uri: new URL('/app', baseURL).href },
    });
    requireStatus(login, 200, 'passwordless sign-in');
    const { code } = (await login.json()) as { code?: string };
    if (!code) throw new Error('Local E2E auth did not return a login code');

    const callback = await api.get(
      `/auth/oauth/passwordless/${encodeURIComponent(code)}?email=${encodeURIComponent(email)}&disable_redirect=true`
    );
    requireStatus(callback, 200, 'passwordless callback');
    await acceptTestWorkspaceTerms(api, userId);

    const state = await api.storageState();
    state.origins.push({
      origin: new URL(baseURL).origin,
      localStorage: [{ name: 'macro:login', value: 'true' }],
    });
    await mkdir(dirname(storageState), { recursive: true, mode: 0o700 });
    await writeFile(storageState, JSON.stringify(state), { mode: 0o600 });
    return () => rm(storageState, { force: true });
  } finally {
    await api.dispose();
  }
}
