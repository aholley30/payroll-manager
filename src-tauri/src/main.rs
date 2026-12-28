#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use tauri_plugin_sql::{Migration, MigrationKind};

fn main() {
    let migrations = vec![Migration {
        version: 1,
        description: "create_pay_periods",
        sql: include_str!("../migrations/001_create_pay_periods.sql"),
        kind: MigrationKind::Up,
    }];

    tauri::Builder::default()
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:payroll-manager.db", migrations)
                .build(),
        )
        .run(tauri::generate_context!())
        .expect("error while running Payroll Manager");
}
