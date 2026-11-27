//! Save already loaded download bytes to a destination selected in GTK.

use std::path::PathBuf;

use gtk::glib::{self, FileSetContentsFlags};
use gtk::prelude::*;
use tauri::Window;
use tauri::ipc::{InvokeBody, Request};
use tokio::sync::oneshot;

const MAX_DOWNLOAD_BYTES: usize = 512 * 1024 * 1024;

#[tauri::command]
pub(crate) async fn save_linux_download(
    window: Window,
    request: Request<'_>,
) -> Result<bool, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("Expected binary download bytes".into());
    };
    if bytes.len() > MAX_DOWNLOAD_BYTES {
        return Err("Download exceeds the size limit".into());
    }
    let name = request
        .headers()
        .get("x-macro-download-name")
        .and_then(|name| name.to_str().ok())
        .and_then(|name| urlencoding::decode(name).ok());
    let name = name
        .as_deref()
        .and_then(|name| name.rsplit(['/', '\\']).next())
        .filter(|name| !matches!(*name, "" | "." | "..") && !name.contains('\0'))
        .unwrap_or("file")
        .to_owned();

    let Some(path) = choose_destination(window, name).await? else {
        return Ok(false);
    };

    let bytes = bytes.clone();
    tauri::async_runtime::spawn_blocking(move || {
        // Require an atomic rename for new files as well as replacements.
        glib::file_set_contents_full(
            path,
            &bytes,
            FileSetContentsFlags::CONSISTENT | FileSetContentsFlags::DURABLE,
            0o600,
        )
        .map_err(|error| error.to_string())
    })
    .await
    .map_err(|error| error.to_string())??;
    Ok(true)
}

async fn choose_destination(window: Window, name: String) -> Result<Option<PathBuf>, String> {
    let (send, receive) = oneshot::channel();
    let owner = window.clone();
    window
        .run_on_main_thread(move || {
            glib::MainContext::default().spawn_local(async move {
                let result = async {
                    let parent = owner.gtk_window().map_err(|error| error.to_string())?;
                    let dialog = gtk::FileChooserNative::new(
                        Some("Save File"),
                        Some(&parent),
                        gtk::FileChooserAction::Save,
                        None,
                        None,
                    );
                    dialog.set_modal(true);
                    dialog.set_do_overwrite_confirmation(true);
                    dialog.set_current_name(&name);
                    let result = if dialog.run_future().await == gtk::ResponseType::Accept {
                        dialog
                            .filename()
                            .map(Some)
                            .ok_or("No local destination selected".into())
                    } else {
                        Ok(None)
                    };
                    dialog.destroy();
                    result
                }
                .await;
                let _ = send.send(result);
            });
        })
        .map_err(|error| error.to_string())?;
    receive.await.map_err(|error| error.to_string())?
}
