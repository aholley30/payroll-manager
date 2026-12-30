# Payroll Manager engineering instructions

## Product and scope
- Windows-only, local-first payroll entry and reporting for a nontechnical user. No accounts, networking, backend server, analytics, subscription, or hosted data service.
- Use Vue 3, strict TypeScript, Vite, shadcn-vue, Tailwind CSS, Tauri 2 and SQLite. Keep Rust limited to necessary native integration.
- The repository may be public: never commit real payroll information, employee details, databases, exports, or backups. Use fictional fixtures.
- See GitHub issues #1–#6 and #12 for scope and acceptance criteria. Avoid adding unrelated features.

## Architecture and contracts
- Use typed contracts for domain models, repository boundaries, validated commands and service interfaces.
- Separate views/components, composables/state, services/business rules and repositories/persistence. Controller layers only when a native command boundary needs one. Do not add an API server.
- UI coordinates user interaction; services own calculations and period-creation rules; repositories own SQLite queries, transactions, and migrations. Avoid calculating money independently in templates or exporters.
- Keep Vue components under 500 lines unless absolutely necessary, and document exceptions. Prefer cohesive components, descriptive names, simple functions, and existing shadcn-vue primitives.
- All imports and re-exports between files inside `src/` must use the `@/` alias, including tests and same-directory files. Never use relative imports or filesystem-absolute paths for internal source files. External package imports remain unchanged.
- Use the recommended ESLint configurations for JS, TypeScript and Vue. Keep lint, strict type checking, unit tests and build passing. Add tests for changed behavior; do not disable checks to make CI green.

## Payroll correctness
- Pay periods are 14 days inclusive, with date-only arithmetic. Display the date range and open latest saved payroll rather than assuming today's date has a saved payroll.
- Two prominent personnel tabs (Employees and 1099 Contractors); three possible pay rates and corresponding hours, fixed pay, bonus, deduction, and notes. Group each rate with its hours on one row, followed by fixed pay, bonus and deduction on a fourth row (wrap on narrow screens). Show a fixed minus sign on the deduction field; accept unsigned decimal amounts only.
- Check amount = sum(rate × hours) + fixed pay + bonus − deduction. Use exact decimal/scaled integer calculations with explicit rounding to cents. Totals sum displayed rounded check amounts. Validate inputs and don't silently clamp negative net pay.
- Creating the next period copies personnel, categories, pay rates, and fixed pay from the most recent earlier period; resets all hours worked, bonus and deduction. Notes are provisionally cleared pending confirmation. Never auto-create from navigation or alter another period's records.
- Deletion is scoped to the selected payroll period, with a confirmation dialog; prior records stay intact. Historical records are provisionally editable until the user decides otherwise.
- Initial payroll creation and every import require an explicitly selected start date; never infer dates from workbook filenames. Import one legacy-format sheet into a new on-schedule period only. Read cached cell values locally without formula evaluation; require review of fixed-pay candidates, ambiguous deductions and reported-total differences. Recoverable workbook issues must appear as actionable, acknowledged warnings with editable provisional amounts; structural ambiguity or unidentified payment data must stop import. Never silently omit nonempty worker rows or overwrite saved payroll.
- Preserve data during updates, use durable autosave with honest save status, version migrations, and validate backup/restore. No silent data loss.

## UI
- Approved single-screen design: title Payroll, Export near top, pay-period range with prior/next arrows and saved-period dropdown (first-period start date is configurable before any payroll exists; no arbitrary date jump thereafter), grand total plus both category subtotals, large equal-width tabs, collapsible person rows, add button at bottom of list, category subtotal, and explicit next-payroll workflow.
- Use 18px semibold, minimum 52px-high category tabs, 16px names/inputs, readable labels, comfortable 44px click targets, accessible keyboard and focus behavior. Delete row is at the bottom of the expanded person's details and opens a shadcn AlertDialog with Cancel and explicit confirmation.
- Use the shadcn-vue-style Select component backed by Reka UI for dropdowns rather than native HTML select controls.
- Provide a single accessible sun/moon light/dark toggle. Default to the system preference until the user chooses a theme; remember their choice. Use the existing Zinc-based tokens, accessible contrast and clear action labels. Avoid decorative badges, unnecessary copy and dashboard complexity.
- Export selected period to Excel and PDF; backups live locally and can be saved separately from the computer.

## Before opening a PR
- Keep changes scoped; run npm run lint, npm run typecheck, npm test and npm run build. Verify Windows Tauri build in CI. Report checks that could not be run and note unresolved behavior decisions. Do not merge on behalf of the user unless explicitly requested.

## Code review rules
- Review as a skeptical, independent reader. Start with the PR diff, then inspect callers, persistence boundaries, relevant tests and the linked acceptance criteria. Do not assume author intent, a green pipeline, or an implementation explanation proves correctness.
- Prioritize specific failures: incorrect pay/deduction arithmetic or rounding, contradictory totals or exports, accidental deletion/mutation of historical payrolls, lost or out-of-order autosave writes, unsafe migrations and backup/restore, silent failures, privacy leaks, excessive native permissions, and significant regressions.
- Treat avoidable obfuscation and over-engineering as actionable maintainability risks. Flag extra abstractions, indirection, generic wrappers, opaque or misleading names/types, hidden side effects, duplicated business rules, or disproportionate architecture only when they obscure behavior, complicate changes, or make defects more likely. Prefer a straightforward alternative; don't demand speculative cleanup or new layers.
- Specifically check strict TypeScript contracts, simple separation of UI/services/repositories, component size and lint/test gaps; distinguish an actual risk from a minor stylistic preference. A small offline app does not need enterprise-scale patterns.
- For each substantive finding, point to exact changed code, explain a realistic failure or maintenance scenario, severity, and the simplest viable correction. Do not manufacture findings, re-report resolved issues, or require unnecessary ceremony. Clearly distinguish verified problems from coverage gaps.
- Review only; no automatic implementation changes, approvals, merges, or disclosure of private payroll data. 
