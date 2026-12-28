# Payroll Manager

A small, offline-first Windows application for preparing payroll reports. No account, server, or internet connection will be required to enter or access payroll data.

> Development build. Payroll entry, period navigation and local autosave are implemented. Excel and PDF report generation is implemented; backups and the Windows installer are pending; do not use this build for real payroll until end-to-end Windows testing is complete.

## Development

Install Node.js 22 LTS (22.13 or newer) and npm. For Tauri on Windows, also install the Rust stable MSVC toolchain, Visual Studio Build Tools with Desktop development with C++, and Microsoft Edge WebView2 Runtime if missing.

```sh
npm ci
npm run dev
```

This opens the frontend at http://127.0.0.1:1420. Browser-only development preview is explicitly marked and uses temporary in-memory data. Use fictional data; the preview resets on reload. For durable SQLite storage and the native desktop window on Windows:

```sh
npm run tauri -- dev
```

Checks:

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run tauri -- build --no-bundle
```

The last command requires Tauri's native prerequisites. Installer bundling will be enabled in the Windows distribution ticket (#6).

The scaffold contains Vue/TypeScript, shadcn-vue-compatible Zinc theme and primitives, Tailwind, theme persistence, and CI. The native SQL plugin runs a versioned migration to create the local `sqlite:payroll-manager.db` database in Tauri’s application config/data location. The repository stores one independent, validated snapshot per pay period and enables only the SQL load, select, and execute permissions. Monetary values use integer cents, and hours are stored in hundredths of an hour; hourly earnings are rounded half-up once per check, followed by fixed pay, bonuses, and deductions. Totals sum rounded check amounts. The workspace serializes automatic saves, prevents period navigation while unsaved changes have failed to persist, and intercepts normal window close while saving. The native single-instance plugin prevents two app processes from editing the same local database independently.

## Reports

Use **Export** in the payroll header to save the selected, fully saved payroll as an Excel workbook or a printable PDF. Both formats use the same calculated check amounts and category totals as the screen. The files are generated locally with bundled fonts; no external services are used. Keep exported payroll files private.

## Structure

- `src/views` / `src/components`: views and UI
- `src/composables`: reactive coordination
- `src/contracts`: typed models and boundaries
- `src/services`: business logic
- `src/repositories`: persistence implementation
- `src-tauri`: native desktop bridge, configuration and capabilities

See [AGENTS.md](AGENTS.md) and issues #1–#6 for engineering and product requirements. Use fictional fixtures only. Never store payroll files or personal information in this repository.
