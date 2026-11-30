//! Background mode for the desktop app: closing the window hides Macro in the
//! system tray instead of quitting, so the connection keeps running and system
//! notifications keep arriving. "Open at login" is an opt-in that starts the
//! app hidden in the tray (`--background`).
//!
//! Kept in one file so the fork's change stays small when merging upstream.
//! Quitting always goes through `AppHandle::exit`, which fires
//! `RunEvent::ExitRequested` like any other exit, so the updater path in
//! `desktop_update::on_exit_requested` keeps working.

use std::{
    path::PathBuf,
    sync::atomic::{AtomicBool, Ordering},
};

use serde::{Deserialize, Serialize};
use tauri::{
    AppHandle, Manager, RunEvent, WindowEvent,
    menu::{Menu, MenuItem},
    plugin::{Builder, TauriPlugin},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

use crate::AppRuntime;

/// Launch argument the login item passes so the app starts hidden.
pub(crate) const BACKGROUND_ARG: &str = "--background";
const SETTINGS_FILE: &str = "desktop-background.json";
const TRAY_ID: &str = "macro-tray";
const OPEN_ID: &str = "open";
const QUIT_ID: &str = "quit";

/// Persisted next to the app's other native config. Missing or unreadable
/// files fall back to the defaults.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct BackgroundSettings {
    /// Closing the window hides the app in the tray. On by default.
    pub(crate) hide_to_tray: bool,
}

impl Default for BackgroundSettings {
    fn default() -> Self {
        Self { hide_to_tray: true }
    }
}

impl BackgroundSettings {
    pub(crate) fn parse(raw: &str) -> Self {
        serde_json::from_str(raw).unwrap_or_default()
    }
}

/// True when the process was started by the login item.
pub(crate) fn is_background_launch<I, S>(args: I) -> bool
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    args.into_iter().any(|arg| arg.as_ref() == BACKGROUND_ARG)
}

/// Whether a window close should hide the window instead of closing it.
pub(crate) fn should_hide_on_close(settings: BackgroundSettings, quitting: bool) -> bool {
    settings.hide_to_tray && !quitting
}

/// Runtime state: the loaded settings, and whether "Quit" was chosen.
pub(crate) struct BackgroundState {
    settings: std::sync::Mutex<BackgroundSettings>,
    quitting: AtomicBool,
    path: Option<PathBuf>,
}

impl BackgroundState {
    fn load(app: &AppHandle<AppRuntime>) -> Self {
        let path = app
            .path()
            .app_config_dir()
            .ok()
            .map(|dir| dir.join(SETTINGS_FILE));
        let settings = path
            .as_ref()
            .and_then(|path| std::fs::read_to_string(path).ok())
            .map(|raw| BackgroundSettings::parse(&raw))
            .unwrap_or_default();
        Self {
            settings: std::sync::Mutex::new(settings),
            quitting: AtomicBool::new(false),
            path,
        }
    }

    fn settings(&self) -> BackgroundSettings {
        *self.settings.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn set(&self, next: BackgroundSettings) -> std::io::Result<()> {
        *self.settings.lock().unwrap_or_else(|e| e.into_inner()) = next;
        let Some(path) = &self.path else {
            return Ok(());
        };
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir)?;
        }
        std::fs::write(path, serde_json::to_vec(&next)?)
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct BackgroundStatus {
    hide_to_tray: bool,
    open_at_login: bool,
}

#[tauri::command]
pub(crate) fn get_background_settings(
    app: AppHandle<AppRuntime>,
    state: tauri::State<'_, BackgroundState>,
) -> Result<BackgroundStatus, String> {
    Ok(BackgroundStatus {
        hide_to_tray: state.settings().hide_to_tray,
        open_at_login: app.autolaunch().is_enabled().map_err(|e| e.to_string())?,
    })
}

#[tauri::command]
pub(crate) fn set_hide_to_tray(
    state: tauri::State<'_, BackgroundState>,
    enabled: bool,
) -> Result<(), String> {
    state
        .set(BackgroundSettings {
            hide_to_tray: enabled,
        })
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) fn set_open_at_login(app: AppHandle<AppRuntime>, enabled: bool) -> Result<(), String> {
    let autolaunch = app.autolaunch();
    if enabled {
        autolaunch.enable()
    } else {
        autolaunch.disable()
    }
    .map_err(|e| e.to_string())
}

/// Quits for real. `exit` raises `ExitRequested`, so the updater still runs.
fn quit(app: &AppHandle<AppRuntime>) {
    if let Some(state) = app.try_state::<BackgroundState>() {
        state.quitting.store(true, Ordering::SeqCst);
    }
    app.exit(0);
}

fn build_tray(app: &AppHandle<AppRuntime>) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, OPEN_ID, "Open", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, QUIT_ID, "Quit", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit_item])?;
    let mut tray = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("Macro")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            OPEN_ID => super::main_window::reveal(app),
            QUIT_ID => quit(app),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                super::main_window::reveal(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

/// Registers the tray, the close-to-tray handling and the login item.
pub(crate) fn plugins() -> (TauriPlugin<AppRuntime>, TauriPlugin<AppRuntime>) {
    let autostart = tauri_plugin_autostart::init(
        MacosLauncher::LaunchAgent,
        Some(vec![BACKGROUND_ARG]),
    );
    // `plugin::Builder` has no `on_window_event`; the close request arrives as a
    // run event. The app-level `Builder::on_window_event` is not used because it
    // would replace the Linux handler in lib.rs.
    let background = Builder::<AppRuntime>::new("macro-background")
        .setup(|app, _api| {
            let handle = app.clone();
            app.manage(BackgroundState::load(&handle));
            if let Err(error) = build_tray(&handle) {
                tracing::warn!(?error, "unable to create the tray icon");
            }
            Ok(())
        })
        .on_event(|app, event| {
            let RunEvent::WindowEvent {
                label,
                event: WindowEvent::CloseRequested { api, .. },
                ..
            } = event
            else {
                return;
            };
            let Some(state) = app.try_state::<BackgroundState>() else {
                return;
            };
            // Tray unavailable (e.g. no status notifier host): closing must
            // still be possible, or the app could not be reached again.
            let tray_present = app.tray_by_id(TRAY_ID).is_some();
            if !tray_present
                || !should_hide_on_close(
                    state.settings(),
                    state.quitting.load(Ordering::SeqCst),
                )
            {
                return;
            }
            api.prevent_close();
            if let Some(window) = app.get_webview_window(label)
                && let Err(error) = window.hide()
            {
                tracing::warn!(?error, "unable to hide the window to the tray");
            }
        })
        .build();
    (autostart, background)
}

#[cfg(test)]
#[path = "background_test.rs"]
mod test;
