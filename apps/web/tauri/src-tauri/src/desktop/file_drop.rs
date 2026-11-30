//! File drops on Linux.
//!
//! WebKitGTK no longer hands dropped files to the page: since its fix for
//! CVE-2025-13947, `DataTransfer::allowsFileAccess()` is false on every
//! non-Cocoa port, so a drop from the file manager reaches `drop` handlers
//! with an empty `dataTransfer.files` (WebKit bug 323277). Linux therefore
//! keeps Tauri's native drag-drop handler on, which reports the dropped
//! paths, and the frontend (`src/lib/tauri/linux-file-drop.ts`) reads them
//! through [`read_dropped_file`] and re-dispatches the drop with real files.
//!
//! Only paths from the most recent native drop are readable, each once, so
//! the command cannot be used to read arbitrary files.

use std::path::PathBuf;
use std::sync::Mutex;

use tauri::ipc::Response;
use tauri::{DragDropEvent, Manager, Runtime, Window, WindowEvent};

/// Larger files fail the read instead of being copied through IPC.
const MAX_DROPPED_FILE_BYTES: u64 = 512 * 1024 * 1024;

/// Paths of the latest native drop that the frontend has not read yet.
#[derive(Default)]
pub(crate) struct DroppedFiles(Mutex<Vec<PathBuf>>);

impl DroppedFiles {
    fn replace(&self, paths: &[PathBuf]) {
        *self.0.lock().unwrap_or_else(|e| e.into_inner()) = paths.to_vec();
    }

    fn take(&self, path: &PathBuf) -> bool {
        let mut allowed = self.0.lock().unwrap_or_else(|e| e.into_inner());
        match allowed.iter().position(|p| p == path) {
            Some(index) => {
                allowed.swap_remove(index);
                true
            }
            None => false,
        }
    }
}

/// Records the paths of a native drop so the frontend may read them.
pub(crate) fn on_window_event<R: Runtime>(window: &Window<R>, event: &WindowEvent) {
    if let WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = event {
        tracing::debug!(count = paths.len(), "native file drop");
        window.state::<DroppedFiles>().replace(paths);
    }
}

/// Returns the bytes of a file from the latest native drop.
#[tauri::command]
pub(crate) async fn read_dropped_file(
    state: tauri::State<'_, DroppedFiles>,
    path: String,
) -> Result<Response, String> {
    let path = PathBuf::from(path);
    if !state.take(&path) {
        return Err("not a dropped file".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let metadata = std::fs::metadata(&path).map_err(|e| e.to_string())?;
        if !metadata.is_file() {
            return Err("not a file".into());
        }
        if metadata.len() > MAX_DROPPED_FILE_BYTES {
            return Err("file too large".into());
        }
        std::fs::read(&path)
            .map(Response::new)
            .map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}
