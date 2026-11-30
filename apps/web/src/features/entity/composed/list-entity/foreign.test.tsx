/**
 * @vitest-environment jsdom
 */
import { cleanup, render, waitFor } from '@solidjs/testing-library';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({ tauri: false, fetchImage: vi.fn() }));
vi.mock('@core/util/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@core/util/platform')>()),
  isTauri: () => native.tauri,
}));
vi.mock('@core/util/platformFetch', () => ({
  platformFetch: native.fetchImage,
}));

import { proxyImageUrl } from '@core/util/imageProxy';
import type { GithubPullRequestEntity } from '../../types/entity';
import { GithubAuthorBadge } from './foreign';

const AVATAR = proxyImageUrl(
  'https://avatars.githubusercontent.com/u/7?s=48&v=4'
);
const entity = {
  metadata: { authorId: 7, authorLogin: 'octocat' },
} as unknown as GithubPullRequestEntity;

const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;

beforeEach(() => {
  URL.createObjectURL = () => 'blob:test/1';
  URL.revokeObjectURL = () => {};
});

afterEach(() => {
  cleanup();
  native.tauri = false;
  native.fetchImage.mockReset();
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
});

it('hands the proxied GitHub avatar straight to the <img> on the web', () => {
  const view = render(() => <GithubAuthorBadge entity={entity} />);
  expect(view.container.querySelector('img')!.getAttribute('src')).toBe(AVATAR);
  expect(native.fetchImage).not.toHaveBeenCalled();
});

it('fetches the proxied GitHub avatar natively in the native apps', async () => {
  native.tauri = true;
  native.fetchImage.mockResolvedValue({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'image/png' }),
    blob: async () => new Blob(['png'], { type: 'image/png' }),
  });
  const view = render(() => <GithubAuthorBadge entity={entity} />);
  // Never the proxy URL: the webview has no session and would get 401.
  expect(view.container.querySelector('img')?.getAttribute('src')).not.toBe(
    AVATAR
  );
  await waitFor(() =>
    expect(view.container.querySelector('img')!.getAttribute('src')).toBe(
      'blob:test/1'
    )
  );
  expect(native.fetchImage).toHaveBeenCalledWith(
    AVATAR,
    expect.objectContaining({ signal: expect.any(AbortSignal) })
  );
});
