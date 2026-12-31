mod controller;
mod library;
mod metadata;
mod mini_player;
mod mpv;
mod openings;
mod perf;
mod player;
mod skips;
mod feed;
mod fileinfo;
mod grimoire;
mod theme_files;
mod thumbnails;
mod update;

use tauri::{Manager, WindowEvent};
use tauri_plugin_window_state::StateFlags;

/// Added to the command line when Windows starts the app at sign-in.
const AUTOSTART_FLAG: &str = "--autostart";

/// The page has drawn its first frame: show the window (minimized when Windows started the app).
#[tauri::command]
fn app_ready(app: tauri::AppHandle) {
    perf::mark_ready();
    reveal_window(&app);
}

fn reveal_window(app: &tauri::AppHandle) {
    let Some(window) = app.get_webview_window("main") else { return };
    if window.is_visible().unwrap_or(false) {
        return;
    }
    if std::env::args().any(|a| a == AUTOSTART_FLAG) {
        let _ = window.minimize();
        let _ = window.show();
    } else {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    perf::mark_start();
    tauri::Builder::default()
        // Must be registered first. Opening the app again just brings the open window forward;
        // two copies would fight over the same database, player and web view data.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        // Remembers the window's size, position and maximized state (not fullscreen: the app
        // should never start in fullscreen just because it was closed during playback; nor the
        // mini player's borderless look).
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    StateFlags::all()
                        - StateFlags::FULLSCREEN
                        - StateFlags::VISIBLE
                        - StateFlags::DECORATIONS,
                )
                .build(),
        )
        // "Start with Windows" (off unless turned on in Settings); such starts begin minimized.
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec![AUTOSTART_FLAG]),
        ))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(player::Player::default())
        .manage(thumbnails::Thumbs::default())
        .manage(feed::Feed::default())
        .manage(openings::Listener::default())
        .setup(|app| {
            let library = library::Library::open(app.handle())?;
            app.manage(metadata::Metadata::new(&library));
            // The configured image scope only covers folders that existed at launch; the images
            // folder is created on first run, so allow it explicitly as well.
            app.asset_protocol_scope().allow_directory(&library.images_dir, true)?;
            // Fonts and sounds the owner adds for a theme (see theme_files.rs).
            let own_files = theme_files::root(app.handle())?;
            std::fs::create_dir_all(&own_files)?;
            app.asset_protocol_scope().allow_directory(&own_files, true)?;
            // Seek bar pictures (see thumbnails.rs).
            let thumbs = thumbnails::root(app.handle())?;
            std::fs::create_dir_all(&thumbs)?;
            app.asset_protocol_scope().allow_directory(&thumbs, true)?;
            // Pictures taken from episodes that have none (see thumbnails.rs).
            let frames = thumbnails::frames_root(app.handle())?;
            std::fs::create_dir_all(&frames)?;
            app.asset_protocol_scope().allow_directory(&frames, true)?;
            app.manage(library);
            // Pick up anything that changed on disk since last time, in the background.
            library::request_scan(app.handle(), None);
            // From then on, notice new files and drives coming and going by itself.
            library::watcher::start(app.handle().clone());
            // A copy of the watch history every day something changed.
            library::backup::start(app.handle().clone());
            controller::start(app.handle().clone());
            // The window starts hidden and the page shows it once it has drawn its first frame
            // (no black flash). Should that never happen, show it anyway.
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_secs(4));
                reveal_window(&handle);
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            player::player_init,
            player::player_command,
            player::player_set_property,
            player::player_get_property,
            player::player_screenshot_dir,
            openings::player_listen,
            skips::player_skips,
            skips::player_skips_ahead,
            thumbnails::thumbs_open,
            thumbnails::episode_frame,
            thumbnails::thumbs_want,
            thumbnails::thumbs_close,
            fileinfo::file_info,
            grimoire::drive_labels,
            grimoire::copy_text,
            update::update_check,
            theme_files::theme_files,
            theme_files::theme_files_open,
            mini_player::player_mini,
            controller::controller_state,
            controller::controller_rumble,
            controller::controller_light,
            controller::controller_pretend,
            controller::controller_pointer,
            library::library_list,
            library::library_add,
            library::library_remove,
            library::library_history,
            library::library_forget,
            library::history_answer,
            library::filler_mark,
            library::filler_choose,
            library::filler_ahead,
            library::backup::backup_copies,
            library::backup::backup_is_cloud,
            library::backup::backup_set_place,
            library::backup::backup_decline,
            library::backup::backup_now,
            library::backup::backup_restore,
            library::backup::backup_page,
            library::library_rescan,
            library::library_focused,
            library::library_scanning,
            library::library_titles,
            library::library_title,
            library::watch_item,
            library::watch_next,
            library::watch_file,
            library::rating_set,
            library::rating_notes,
            library::rating_dismiss,
            library::watch_save,
            library::watch_set,
            library::watch_undo,
            library::idle_seconds,
            library::watch_continue,
            library::watch_stats,
            feed::feed_play,
            feed::feed_next,
            feed::feed_set,
            feed::feed_stop,
            library::tv::tv_all,
            library::tv::tv_put_right,
            library::tv::tv_log,
            library::tv::tv_diary,
            library::tv::tv_channel_save,
            library::tv::tv_channel_delete,
            library::watch_hide,
            library::watch_set_title,
            library::watch_again,
            library::watch_not_again,
            library::library_search,
            library::library_person,
            library::library_list_set,
            library::library_banner_set,
            metadata::metadata_status,
            metadata::metadata_search,
            metadata::metadata_match_title,
            metadata::metadata_match_season,
            metadata::settings_tmdb_key,
            metadata::settings_set_tmdb_key,
            metadata::ui_setting,
            metadata::ui_settings,
            app_ready,
            perf::perf_stress_args,
            perf::perf_save,
            perf::perf_exit,
            perf::perf_startup,
            perf::perf_usage,
            metadata::set_ui_setting,
        ])
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    // Closed from the mini player: the normal window is what gets remembered.
                    mini_player::restore(window.app_handle());
                }
                if window.label() == "main" && player::begin_close(window.app_handle()) {
                    api.prevent_close();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

