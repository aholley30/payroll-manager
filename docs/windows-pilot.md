# Windows pilot checklist

**Status:** automated tests and CI packaging are not a substitute for an install test. This checklist must be run on the target Windows computer with fictional workers and amounts before it is used for real payroll.

## Installation

1. Obtain the `payroll-manager-windows-x64` artifact from a successful **CI** run for the intended commit. In GitHub Actions, select that run and download the named artifact.
2. Extract the ZIP and verify that the setup executable comes from that run. The installer is unsigned; Windows may warn about an unknown publisher. Do not disable SmartScreen or other Windows security features.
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

## Before distributing

Record the Windows version, test build commit, result and any failures. Resolve issues affecting pay accuracy, restore integrity or persistence before entering real records. The one-time Excel import is tracked separately in #12 and needs the real workbook's sanitized layout; do not treat that feature as ready.

## Everyday use

Open the desktop shortcut, select a payroll date range, enter hours and amounts, use the Employees and 1099 Contractors tabs, add/remove people, and wait for "All changes saved." Use **Start next payroll** for the next period, **Export** for reports, and **Settings → Save backup** to protect all history. Store backup files securely, separately from the computer.
