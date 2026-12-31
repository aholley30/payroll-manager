# Payroll Manager

A small, offline-first Windows application for preparing payroll reports. No account, server, or internet connection will be required to enter or access payroll data.

> Development build. Payroll entry, period navigation and local autosave are implemented. Excel and PDF report generation is implemented; local backups, Excel import and Windows packaging are implemented; hands-on Windows and real workbook verification are pending; do not use this build for real payroll until end-to-end Windows testing is complete.

## Download for Windows

**[Download Payroll Manager for Windows (GitHub Releases)](https://github.com/aholley30/payroll-manager/releases)**

1. Open the newest pilot release and look under **Assets**.
2. Download `payroll-manager-windows-x64.exe`, then run it on a 64-bit Windows computer. (No ZIP extraction or GitHub account is needed for a public release.)
3. Install for your Windows user. Choose **Create desktop shortcut** on the final installer page, or launch Payroll Manager from the Start menu.

The Windows pilot installer is unsigned; Windows may warn about an unknown publisher. Only use the installer from this repository and do not disable Windows security protections. If the Microsoft Edge WebView2 runtime is missing, setup may need internet access to install it. The app itself works offline.

If no release has been published yet, use the CI installer as described in the [Windows pilot checklist](docs/windows-pilot.md). Test with fictional payroll until the checklist is complete.

## Screenshots

These screenshots show the browser preview using fictional employees and payroll figures. The installed Windows app provides import and backup through Settings instead of the preview's import shortcut.

**Payroll overview**

![Light-mode payroll overview showing the pay-period range, totals, employee and contractor tabs, and collapsible worker list](docs/screenshots/payroll-overview.jpg)

<details>
<summary><strong>Employee editor in dark mode</strong></summary>

![Dark-mode employee editor showing three pay rate and hours pairs, fixed pay, bonus, deduction, and calculated check amount](docs/screenshots/employee-editor-dark.jpg)

</details>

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

The last command requires Tauri's native prerequisites. To build the Windows NSIS installer, use `npm run tauri -- build --bundles nsis` on Windows. CI also builds and uploads this installer for development testing. See [Publishing Windows pilot releases](docs/windows-pilot.md#publishing-windows-pilot-releases) for the release workflow and the rest of the checklist for installation and validation.

The scaffold contains Vue/TypeScript, shadcn-vue-compatible Zinc theme and primitives, Tailwind, theme persistence, and CI. The native SQL plugin runs a versioned migration to create the local `sqlite:payroll-manager.db` database in Tauri’s application config/data location. The repository stores one independent, validated snapshot per pay period and enables only the SQL load, select, and execute permissions. Monetary values use integer cents, and hours are stored in hundredths of an hour; hourly earnings are rounded half-up once per check, followed by fixed pay, bonuses, and deductions. Totals sum rounded check amounts. The workspace serializes automatic saves, prevents period navigation while unsaved changes have failed to persist, and intercepts normal window close while saving. The native single-instance plugin prevents two app processes from editing the same local database independently.

## Import an existing payroll

From the first-launch screen, choose **Import existing payroll**, or open **Settings → Import from Excel**. Choose the start date manually (the app displays the 14-day range) and select a local .xlsx workbook. Select the relevant sheet if it contains multiple sheets. The importer recognizes the legacy two-section payroll layout (the fictional fixture is under `tests/fixtures/`); it never guesses from filenames or executes formulas. Review one-hour payments to distinguish salary/fixed pay from hours actually worked, and confirm ambiguous notes/deductions. Expand workers to correct payment details and compare the calculated checks/totals with the workbook. Warnings require explicit acknowledgment. Recoverable source issues appear as warnings, not blockers: unused zero-pay template rows and incomplete repeated headers are recognized, and missing, invalid, or overly precise inputs are flagged next to editable provisional values. Review and correct these values before accepting the calculated amounts. An unreadable or unrecognized layout, or a paid row without an identifiable worker, still requires correction before importing. Import saves a new period only; existing and off-schedule periods are rejected. One workbook/sheet per import; repeat for earlier periods as needed.

The layout was reconstructed from a PDF and has been checked locally against a supplied Excel workbook. Use trusted local workbooks smaller than 5 MB; verify the real workbook and calculated amounts on the target Windows computer before relying on imported payroll.

## Reports

Use **Export** in the payroll header to save the selected, fully saved payroll as an Excel workbook or a printable PDF. Both formats use the same calculated check amounts and category totals as the screen. The files are generated locally with bundled fonts; no external services are used. Keep exported payroll files private.

## Backup and restore

In the installed Windows app, open **Settings → Save backup** to save a versioned JSON copy of all saved pay periods. Store backups separately from the computer (for example, on a protected external drive); the file contains payroll data and is not encrypted by this app. Settings shows the most recent successful manual backup on this device.

To restore, choose a backup file, check its date and pay-period count, and explicitly confirm replacement of the entire saved history. The app validates the file and flushes pending saves first, writes a separate safety backup in the application's local data directory, then replaces the history in one atomic SQLite statement. A failure before replacement leaves the saved history unchanged. The latest restored period opens automatically.

## Structure

- `src/views` / `src/components`: views and UI
- `src/composables`: reactive coordination
- `src/contracts`: typed models and boundaries
- `src/services`: business logic
- `src/repositories`: persistence implementation
- `src-tauri`: native desktop bridge, configuration and capabilities

See [AGENTS.md](AGENTS.md) and issues #1–#6 for engineering and product requirements. Use fictional fixtures only. Never store payroll files or personal information in this repository.
