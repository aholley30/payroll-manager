# Windows pilot checklist

**Status:** automated tests and CI packaging are not a substitute for an install test. This checklist must be run on the target Windows computer with fictional workers and amounts before it is used for real payroll.

## Installation

1. Open [GitHub Releases](https://github.com/aholley30/payroll-manager/releases), select the intended pilot version, and download `payroll-manager-windows-x64.exe` under **Assets**. Use the optional SHA-256 checksum to verify the download.
2. Verify that the setup executable comes from this repository’s release. The installer is unsigned; Windows may warn about an unknown publisher. Do not disable SmartScreen or other Windows security features. If testing an unreleased commit, download the `payroll-manager-windows-x64` artifact from its successful **CI** run and extract the ZIP instead.
3. Run setup as the intended Windows user. Choose **Create desktop shortcut** on the finish page. Check that the desktop shortcut and Start menu entry open the app. If WebView2 is missing, setup may require internet access to install Microsoft's runtime.
4. Disconnect the network and verify that the installed app still opens and works. No account or server should be required.

## Payroll and accessibility

- [ ] Empty database: choose the actual first 14-day pay-period start, confirm creation and verify the displayed inclusive range.
- [ ] Add two fictional employees and one fictional contractor. Verify tabs, row expansion and keyboard operation (Tab, Enter, Escape, arrow keys in dropdowns).
- [ ] Example employee: $20.00 × 80 hours, $15.00 × 2 hours, third rate $10.00 × 1.50 hours, fixed pay $100.00, bonus $25.00, deduction $50.00. Expected check: **$1,720.00**. Verify both category subtotals and grand total with other entries.
- [ ] Verify decimal input, fixed deduction minus prefix, rejecting signed input and negative check warning when deductions exceed earnings.
- [ ] Delete a row, cancel first, then confirm; only the selected period should change.
- [ ] Close and reopen after "All changes saved"; all values persist. Rapidly edit multiple fields and navigate; verify the latest values persist.
- [ ] Start next payroll; names, categories, rates and fixed pay carry forward; hours, bonus, deduction and notes reset. Previous payroll stays unchanged.
- [ ] Verify historical dropdown, previous/next arrows, no automatic creation of missing periods, and latest period on reopening.
- [ ] Verify system theme before a manual choice; toggle light/dark and restart; check saved manual choice. Open a second instance and verify the existing window is focused.
- [ ] Resize the window and inspect readable inputs, focus rings, menus and dialogs at the intended Windows display scaling.

## Exports and backups

- [ ] Export the selected saved payroll to XLSX and PDF in a folder with spaces in its path. Open both files. Compare date range, all names and categories, all rate/hour fields, notes, fixed pay, bonus, signed deduction, check amounts, subtotals and grand total with the app. Check that landscape PDF prints legibly (including accented names, long notes, and multiple pages). Confirm cancelled Save As does not report success.
- [ ] Settings: save a JSON backup to an external drive or another protected folder, and verify last backup date.
- [ ] Edit the payroll, then pick that backup. Cancel replacement first; confirm no changes. Re-select the backup and confirm; verify the old values return and the safety-copy file exists at the shown path.
- [ ] Reopen after restore; verify all restored periods, totals and latest selection.
- [ ] Pick a malformed JSON or incompatible backup version; verify a clear error and unchanged data.
- [ ] Try a save location without write access; verify failure is reported rather than success.
- [ ] With the app closed, install a newer build with the same application identifier and same Windows user. Confirm saved data and appearance remain intact. Make a backup before updating; do not select removal of app data when uninstalling.

## Excel import

- [ ] In a fresh fictional-data installation, the first-payroll start date is blank. Verify **Start first payroll** cannot proceed until a start date is chosen; confirm the displayed inclusive 14-day range. Test the import path with a separate empty pilot database or a safely backed-up test database.
- [ ] Choose **Import existing payroll** and pick `tests/fixtures/legacy-payroll.xlsx`. Select December 5, 2026 as the first day. Choose fixed pay for Example Employee A and Example Contractor B, and hourly for Example Employee F. Verify 7 employees, 6 contractors (including the zero-hour workers), total $11,157.64, employee subtotal $6,828.13 and contractor subtotal $4,329.51.
- [ ] Expand an imported worker and change an amount. Verify the recalculated check, totals and warning; correct it back and confirm reconciliation. Try incomplete/invalid amount inputs; confirmation must wait until corrected.
- [ ] With a fictional copy of the workbook, remove the repeated contractor check heading and leave an old rate on an unnamed zero-pay template row. Verify import remains available after warning acknowledgment. Try a missing rate on a named worker and confirm it can be corrected in the preview. An unnamed paid row must still stop import.
- [ ] Cancel the import before saving; verify no empty payroll is created. Choose another file with the same worksheet name and verify no preview values are carried over. Repeat and confirm import. Reopen and verify all 13 workers and values.
- [ ] Try the same range and an off-cycle range from Settings; both must be rejected. Import a different aligned historical period without replacing the latest. Start the next period and verify only fixed pay is carried as money ($4,550.00 for the fictional sample), hourly rates persist, and hours, bonus, deductions and notes reset.
- [ ] Select an invalid/non-XLSX file and a worksheet with malformed rows; verify helpful errors with no saved changes. Cancel the native chooser and verify the preview is unchanged.
- [ ] Test the mother's actual source workbook privately on the target computer; compare every imported name/category/amount/check and total. Review any differences before using real payroll. Never upload that file or commit it.

## Before distributing

Record the Windows version, test build commit, result and any failures. Resolve issues affecting pay accuracy, restore integrity or persistence before entering real records. The one-time Excel import (#12) is implemented for a PDF-derived layout; real workbook compatibility must be verified locally before real payroll use.

## Everyday use

Open the desktop shortcut, select a payroll date range, enter hours and amounts, use the Employees and 1099 Contractors tabs, add/remove people, and wait for "All changes saved." Use **Start next payroll** for the next period, **Export** for reports, and **Settings → Save backup** to protect all history. Store backup files securely, separately from the computer.


## Publishing Windows pilot releases

1. Merge the intended changes into `main`. For subsequent versions, update the version consistently in `package.json`, `package-lock.json` (including its root package), `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json` before merging. Use a new version for each release.
2. Open **Actions → Publish Windows pilot → Run workflow**, choose `main`, and run it. The workflow reuses CI to run frontend checks and build the Windows installer from that exact commit.
3. After all checks pass, the workflow creates a versioned Git tag and publishes a prerelease containing the standalone Windows x64 installer and its SHA-256 checksum. Find it on [GitHub Releases](https://github.com/aholley30/payroll-manager/releases). Share that release page, not the CI artifact link.

The workflow does not replace previous releases or publish automatically when a pull request is merged. If publishing fails after a tag or draft release has been created, inspect the tag and draft in GitHub before trying again; never overwrite an existing published version. Pilots stay marked as prereleases until hands-on Windows verification is complete.
