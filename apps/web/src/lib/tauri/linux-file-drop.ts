import { fireAndForget } from '@core/util/fireAndForget';
import { isDesktopPlatform } from '@core/util/platform';
import { resolveUploadContentType } from '@core/util/uploadContentType';
import { invoke } from '@tauri-apps/api/core';
import type { PhysicalPosition } from '@tauri-apps/api/dpi';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { type as osType } from '@tauri-apps/plugin-os';
import { onCleanup } from 'solid-js';

/**
 * File drops in the Linux desktop app.
 *
 * WebKitGTK hides dropped files from the page (`dataTransfer.files` is empty
 * on every non-Cocoa port since its CVE-2025-13947 fix), so the `fileDrop`
 * and `fileFolderDrop` handlers would only ever see an empty drop. Linux keeps
 * Tauri's native drag-drop handler on instead: it reports the dropped paths,
 * this module reads them through `read_dropped_file` (which only serves the
 * latest native drop) and dispatches a `drop` carrying those files at the
 * drop position, so every existing drop target works unchanged.
 */
export function useLinuxFileDrop(): void {
  if (!isDesktopPlatform() || osType() !== 'linux') return;

  const unlisten = getCurrentWebview().onDragDropEvent((event) => {
    if (event.payload.type !== 'drop') return;
    fireAndForget(
      redispatchDrop(event.payload.paths, event.payload.position),
      'linux-file-drop'
    );
  });
  onCleanup(() =>
    fireAndForget(
      unlisten.then((fn) => fn()),
      'linux-file-drop'
    )
  );
}

async function redispatchDrop(
  paths: string[],
  position: PhysicalPosition
): Promise<void> {
  // The native position is in physical pixels; the page's CSS pixels also
  // carry the desktop zoom, so derive the scale from the webview's real size.
  const size = await getCurrentWebview().size();
  const scale = window.innerWidth > 0 ? size.width / window.innerWidth : 1;
  const clientX = position.x / scale;
  const clientY = position.y / scale;
  const target = document.elementFromPoint(clientX, clientY);
  if (!target) return;

  const files = await Promise.all(paths.map(readDroppedFile));
  const dataTransfer = new DataTransfer();
  for (const file of files) {
    if (file) dataTransfer.items.add(file);
  }
  target.dispatchEvent(
    new DragEvent('drop', {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX,
      clientY,
      dataTransfer,
    })
  );
}

/** Folders, oversized and vanished files resolve to undefined. */
async function readDroppedFile(path: string): Promise<File | undefined> {
  const name = path.split('/').pop() || 'file';
  try {
    const bytes = await invoke<ArrayBuffer>('read_dropped_file', { path });
    return new File([bytes], name, {
      type: resolveUploadContentType({ name }) ?? '',
    });
  } catch (error) {
    console.warn('Dropped file could not be read', error);
    return undefined;
  }
}
