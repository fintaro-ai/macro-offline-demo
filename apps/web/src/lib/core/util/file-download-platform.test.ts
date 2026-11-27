import { Blob as NodeBlob } from 'node:buffer';
import { downloadFile } from '@filesystem/download';
import { invoke } from '@tauri-apps/api/core';
import { type as osType } from '@tauri-apps/plugin-os';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ platform: 'desktop', failure: vi.fn() }));
vi.mock('@core/util/platform', () => ({
  isPlatform: (platform: string) => platform === mocks.platform,
}));
vi.mock('@core/component/Toast/Toast', () => ({
  toast: { failure: mocks.failure },
}));
vi.mock('@core/mobile/exportAndroidFileWithProgress', () => ({
  exportAndroidFileWithProgress: vi.fn(),
}));
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@tauri-apps/plugin-os', () => ({ type: vi.fn() }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.platform = 'desktop';
  vi.mocked(osType).mockReturnValue('linux');
  vi.stubGlobal('Blob', NodeBlob);
  vi.stubGlobal('URL', {
    createObjectURL: vi.fn(() => 'blob:download'),
    revokeObjectURL: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ['Résumé.pdf', 'application/pdf', new Uint8Array([37, 80, 68, 70, 10, 255])],
  ['notes.txt', 'text/plain', new Uint8Array([104, 105, 10])],
])(
  'saves %s through the Linux picker without changing its bytes',
  async (name, type, bytes) => {
    vi.mocked(invoke).mockResolvedValue(true);

    await expect(
      downloadFile(new Blob([bytes], { type }), name)
    ).resolves.toEqual({
      saved: true,
    });
    expect(invoke).toHaveBeenCalledWith('save_linux_download', bytes.buffer, {
      headers: { 'X-Macro-Download-Name': encodeURIComponent(name) },
    });
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
  }
);

it('does not report a cancelled Linux chooser as a failed download', async () => {
  vi.mocked(invoke).mockResolvedValue(false);

  await expect(downloadFile(new Blob([]), 'fixture.pdf')).resolves.toEqual({
    saved: false,
    canceled: true,
  });
  expect(mocks.failure).not.toHaveBeenCalled();
});

it.each(['Disk full', 'Command save_linux_download not found'])(
  'shows a visible failure when Linux returns %s',
  async (error) => {
    vi.mocked(invoke).mockRejectedValue(error);

    await expect(downloadFile(new Blob([]), 'fixture.pdf')).resolves.toEqual({
      saved: false,
    });
    expect(mocks.failure).toHaveBeenCalledOnce();
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled();
  }
);

it.each([
  ['web', 'linux'],
  ['desktop', 'macos'],
] as const)('keeps anchor downloads on %s / %s', async (platform, os) => {
  mocks.platform = platform;
  vi.mocked(osType).mockReturnValue(os);

  await expect(downloadFile(new Blob([]), 'fixture.pdf')).resolves.toEqual({
    saved: true,
  });
  expect(invoke).not.toHaveBeenCalled();
  expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledOnce();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:download');
});
