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
import { Avatar } from './Avatar';

const PICTURE = 'https://pictures.example.test/avatar.png';

const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;
let revoked: string[];

beforeEach(() => {
  revoked = [];
  URL.createObjectURL = () => 'blob:test/1';
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url);
  };
});

afterEach(() => {
  cleanup();
  native.tauri = false;
  native.fetchImage.mockReset();
  URL.createObjectURL = originalCreate;
  URL.revokeObjectURL = originalRevoke;
});

function response(status = 200) {
  return {
    ok: status === 200,
    status,
    headers: new Headers({ 'content-type': 'image/png' }),
    blob: async () => new Blob(['png'], { type: 'image/png' }),
  };
}

it('hands the proxy URL straight to the <img> on the web', () => {
  const view = render(() => (
    <Avatar>
      <Avatar.Image src={PICTURE} alt="A" />
    </Avatar>
  ));
  expect(view.container.querySelector('img')!.getAttribute('src')).toBe(
    proxyImageUrl(PICTURE)
  );
  expect(native.fetchImage).not.toHaveBeenCalled();
});

it('fetches a proxied picture with the native session in the native apps', async () => {
  native.tauri = true;
  native.fetchImage.mockResolvedValue(response());
  const view = render(() => (
    <Avatar>
      <Avatar.Image src={PICTURE} alt="A" />
    </Avatar>
  ));
  const image = view.container.querySelector('img')!;
  // Never the proxy URL: the webview has no session and would get 401.
  expect(image.getAttribute('src')).not.toBe(proxyImageUrl(PICTURE));
  await waitFor(() => expect(image.getAttribute('src')).toBe('blob:test/1'));
  expect(native.fetchImage).toHaveBeenCalledWith(
    proxyImageUrl(PICTURE),
    expect.objectContaining({ signal: expect.any(AbortSignal) })
  );
  view.unmount();
  expect(revoked).toEqual(['blob:test/1']);
});

it('falls back when the native fetch fails', async () => {
  native.tauri = true;
  native.fetchImage.mockResolvedValue(response(401));
  const view = render(() => (
    <Avatar>
      <Avatar.Image src={PICTURE} alt="A" />
    </Avatar>
  ));
  const image = view.container.querySelector('img')!;
  await waitFor(() => expect(image.hasAttribute('data-failed')).toBe(true));
});
