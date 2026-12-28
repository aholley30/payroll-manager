#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri::Manager;
use tauri_plugin_sql::{Migration, MigrationKind};

fn main() {
    let migrations = vec![
        Migration {
            version: 1,
            description: "create_pay_periods",
            sql: include_str!("../migrations/001_create_pay_periods.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "atomic_restore",
            sql: include_str!("../migrations/002_atomic_restore.sql"),
            kind: MigrationKind::Up,
        },
    ];

    tauri::Builder::default()
        // Prevent a second app process from overwriting the first process's unsaved edits.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:payroll-manager.db", migrations)
                .build(),
        )
        .run(tauri::generate_context!())
        .expect("error while running Payroll Manager");
}
