import { toast } from '@core/component/Toast/Toast';
import { exportAndroidFileWithProgress } from '@core/mobile/exportAndroidFileWithProgress';
import { isPlatform } from '@core/util/platform';
import { invoke } from '@tauri-apps/api/core';
import { type as osType } from '@tauri-apps/plugin-os';

// Match the native command's limit before allocating an IPC buffer.
const MAX_LINUX_DOWNLOAD_BYTES = 512 * 1024 * 1024;

/**
 * Hands a Blob to the platform's save flow. Browsers download immediately;
 * Android and Linux open a save dialog. `saved` is false when the user cancels or the
 * save fails; failures are already reported with a toast, so callers only
 * need the outcome to decide what happens next.
 */
export async function downloadFile(
  blob: Blob,
  name: string
): Promise<{ saved: boolean; canceled?: true }> {
  try {
    if (isPlatform('android')) {
      const { canceled } = await exportAndroidFileWithProgress(blob, name);
      return { saved: !canceled };
    }
    if (isPlatform('desktop') && osType() === 'linux') {
      if (blob.size > MAX_LINUX_DOWNLOAD_BYTES) {
        toast.failure('Unable to save file', {
          subtext: 'The file is larger than 512 MB.',
        });
        return { saved: false };
      }
      const saved = await invoke<boolean>(
        'save_linux_download',
        await blob.arrayBuffer(),
        { headers: { 'X-Macro-Download-Name': encodeURIComponent(name) } }
      );
      return saved ? { saved: true } : { saved: false, canceled: true };
    }
    downloadWithAnchor(blob, name);
    return { saved: true };
  } catch (error) {
    if (error === 'Command save_linux_download not found') {
      toast.failure('Unable to save file', {
        subtext: 'Update the desktop app or download the file in your browser.',
      });
      return { saved: false };
    }
    console.error('Unable to save file', error);
    toast.failure('Unable to save file');
    return { saved: false };
  }
}

function downloadWithAnchor(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  let anchor: HTMLAnchorElement | null = null;
  try {
    anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.ariaLabel = 'hidden-download-link';
    anchor.style.display = 'none';

    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    // Clean up even if an error occurs
    if (anchor != null) {
      document.body.removeChild(anchor);
    }
    URL.revokeObjectURL(url);
  }
}
