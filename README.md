# Payroll Manager

A small, offline-first Windows application for preparing payroll reports. No account, server, or internet connection will be required to enter or access payroll data.

> Development foundation only. Payroll entry, SQLite schema, reports, backups, and the Windows installer are pending; do not use this build for real payroll.

## Development

Install Node.js 22 LTS (22.13 or newer) and npm. For Tauri on Windows, also install the Rust stable MSVC toolchain, Visual Studio Build Tools with Desktop development with C++, and Microsoft Edge WebView2 Runtime if missing.

```sh
npm ci
npm run dev
```

This opens the frontend at http://localhost:1420. For the native desktop window on Windows:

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

The scaffold contains Vue/TypeScript, shadcn-vue-compatible Zinc theme and primitives, Tailwind, theme persistence, a Tauri SQLite plugin registration, and CI. SQLite schema and repository operations are implemented separately in #2. The SQL capability is intentionally not enabled until the repository is implemented.

## Structure

- `src/views` / `src/components`: views and UI
- `src/composables`: reactive coordination
- `src/contracts`: typed models and boundaries
- `src/services`: business logic
- `src/repositories`: persistence implementation
- `src-tauri`: native desktop bridge, configuration and capabilities

See [AGENTS.md](AGENTS.md) and issues #1–#6 for engineering and product requirements. Use fictional fixtures only. Never store payroll files or personal information in this repository.
