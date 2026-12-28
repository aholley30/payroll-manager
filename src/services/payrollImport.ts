import type { DateOnly, PayPeriod, PayrollCategory, PayrollEntry, PayrollTotals } from '@/contracts/payroll'
import type { ImportCell, ImportDraft, ImportRow, ImportRowDecision, ImportSheet } from '@/contracts/payrollImport'
import { IMPORT_CATEGORY_NAMES } from '@/contracts/payrollImport'
import { endDateFor, validatePayPeriod } from '@/services/payPeriod'
import { calculateCheckCents, calculatePayrollTotals, createPayrollEntry } from '@/services/payroll'
import { formatCents, parseHundredths } from '@/services/payrollFormat'

const headerLabels = ['PAYRATE 1', 'HOURS', 'PAYRATE 2', 'HOURS', 'PAYRATE 3', 'HOURS', 'BONUS', 'CHECK AMOUNT']
type Layout = { rateStart: number; name: number; check: number; notes: number }

function label(value: unknown): string {
  return typeof value === 'string' ? value.trim().toUpperCase().replace(/\s+/g, ' ').replace(/:\s*$/, '').replace(/:+$/, '') : ''
}

function normalizedHeader(value: unknown): string {
  return label(value).replace(/^PAY RATE /, 'PAYRATE ')
}

function empty(value: unknown): boolean {
  return value === null || value === undefined || typeof value === 'string' && value.trim() === ''
}

function findLayout(row: ImportCell[]): Layout | null {
  const start = row.findIndex((cell, index) => index > 0 && normalizedHeader(cell.value) === 'PAYRATE 1'
    && headerLabels.every((heading, offset) => normalizedHeader(row[index + offset]?.value) === heading))
  if (start < 0) return null
  const name = start - 1
  const check = start + 7
  const notes = check + 1
  const nameHeading = label(row[name]?.value)
  const noteHeading = label(row[notes]?.value)
  if (nameHeading && !['NAME', 'EMPLOYEE', 'EMPLOYEES', '1099 CONTRACTORS', 'CONTRACTORS'].includes(nameHeading)) return null
  if (noteHeading && !['NOTES/DEDUCTIONS', 'NOTES / DEDUCTIONS'].includes(noteHeading)) return null
  return { rateStart: start, name, check, notes }
}

function contractorHeader(row: ImportCell[], layout: Layout): boolean {
  return row.slice(0, layout.rateStart).some(cell => ['1099 CONTRACTORS', 'CONTRACTORS'].includes(label(cell.value)))
}

/** Accept exact decimal cells or conventional signed US dollar text, not rounded guesses. */
function signedAmount(value: unknown, currency: boolean): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null
  let text = String(value).trim().replace(/^−/, '-')
  const negative = text.startsWith('-')
  if (negative) text = text.slice(1)
  if (currency) {
    text = text.replace(/^\$/, '')
    if (text.includes(',')) {
      if (!/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(text)) return null
      text = text.replaceAll(',', '')
    }
  }
  const amount = parseHundredths(text)
  return amount === null ? null : negative ? -amount : amount
}

function readInput(cell: ImportCell | undefined, name: string, row: number, warnings: string[], currency: boolean): number {
  if (cell?.formula !== undefined) {
    if (empty(cell.value)) throw new Error(`Row ${row}: ${name} has no cached value. Recalculate and save the workbook.`)
    warnings.push(`Row ${row}: ${name} is a cached formula result. Verify the value.`)
  }
  if (empty(cell?.value)) return 0
  const amount = signedAmount(cell?.value, currency)
  if (amount === null || amount < 0) {
    throw new Error(`Row ${row}: ${name} must be a nonnegative number with at most two decimal places.`)
  }
  return amount
}

function sequenceNumber(value: unknown): boolean {
  return typeof value === 'number' ? Number.isSafeInteger(value) && value >= 0
    : typeof value === 'string' && /^\d+$/.test(value.trim())
}

function reportedAmount(cell: ImportCell | undefined): number | null {
  return signedAmount(cell?.value, true)
}

function parseWorker(row: ImportCell[], layout: Layout, category: PayrollCategory, sourceRow: number, warnings: string[]): ImportRow | null {
  const { name, rateStart, check, notes } = layout
  const unexpected = row.some((cell, col) => {
    if (col >= name && col <= notes) return false
    // A sequence number immediately before the name is not a person or a payment.
    if (col === name - 1 && sequenceNumber(cell.value)) return false
    return !empty(cell.value) || cell.formula !== undefined
  })
  if (unexpected) throw new Error(`Row ${sourceRow}: unexpected data outside the payroll columns.`)
  const nameCell = row[name]
  if (empty(nameCell?.value)) {
    const hasInput = row.slice(rateStart, check).some(cell => !empty(cell.value) || cell.formula !== undefined)
    const hasAdjustment = !empty(row[notes]?.value) || row[notes]?.formula !== undefined
    const reported = reportedAmount(row[check])
    if (!hasInput && !hasAdjustment && !nameCell?.formula
      && (reported === 0 || empty(row[check]?.value) || row[check]?.value === '-')) return null
    throw new Error(`Row ${sourceRow}: payment data has no worker name.`)
  }
  if (typeof nameCell?.value !== 'string' || nameCell.formula !== undefined || !nameCell.value.trim()) {
    throw new Error(`Row ${sourceRow}: expected a worker name as text.`)
  }

  const entry = createPayrollEntry(`import-row-${sourceRow}`, nameCell.value, category)
  for (const index of [0, 1, 2] as const) {
    const rate = row[rateStart + index * 2]
    const hours = row[rateStart + index * 2 + 1]
    const rateCents = readInput(rate, `pay rate ${index + 1}`, sourceRow, warnings, true)
    const hoursHundredths = readInput(hours, `hours ${index + 1}`, sourceRow, warnings, false)
    if (empty(rate?.value) && hoursHundredths > 0) throw new Error(`Row ${sourceRow}: hours have no corresponding pay rate.`)
    if (rateCents > 0 && empty(hours?.value)) warnings.push(`Row ${sourceRow}: blank hours ${index + 1} treated as zero.`)
    entry.rateHours[index] = { rateCents, hoursHundredths }
  }
  entry.bonusCents = readInput(row[check - 1], 'bonus', sourceRow, warnings, true)
  const adjustment = row[notes]
  let adjustmentNeedsReview = false
  if (!empty(adjustment?.value)) {
    if (typeof adjustment?.value !== 'string' && typeof adjustment?.value !== 'number') {
      throw new Error(`Row ${sourceRow}: notes/deductions must be text or an amount.`)
    }
    const amount = signedAmount(adjustment.value, true)
    if (amount !== null && amount <= 0) {
      entry.deductionCents = Math.abs(amount)
    } else {
      entry.notes = String(adjustment.value)
      // Numbers or mixed text containing a number might encode a deduction.
      adjustmentNeedsReview = /[\d$]/.test(entry.notes)
    }
  }
  if (adjustment?.formula !== undefined) {
    if (empty(adjustment.value)) throw new Error(`Row ${sourceRow}: notes/deductions has no cached value.`)
    warnings.push(`Row ${sourceRow}: notes/deductions is a cached formula result. Verify the value.`)
  }
  calculateCheckCents(entry)
  return {
    sourceRow, entry, reportedCheckCents: reportedAmount(row[check]),
    oneHourSlots: entry.rateHours.flatMap((slot, index) => slot.rateCents > 0 && slot.hoursHundredths === 100 ? [index] : []),
    adjustmentNeedsReview,
  }
}

export function parsePayrollSheet(sheet: ImportSheet): ImportDraft {
  const draft: ImportDraft = { rows: [], reportedTotals: { employeeCents: null, contractorCents: null, totalCents: null }, warnings: [] }
  let layout: Layout | null = null
  let category: PayrollCategory = 'employee'
  let seenEmployee = false
  let seenContractor = false
  const totalsSeen = new Set<keyof PayrollTotals>()
  let sectionEnded = false

  for (const [index, row] of sheet.cells.entries()) {
    const sourceRow = index + 1
    if (row.every(cell => empty(cell.value) && cell.formula === undefined)) continue
    const header = findLayout(row)
    if (header) {
      const contractor = contractorHeader(row, header)
      if (contractor ? !seenEmployee || seenContractor : seenEmployee) {
        throw new Error(`Row ${sourceRow}: unexpected payroll section header.`)
      }
      category = contractor ? 'contractor' : 'employee'
      seenContractor ||= contractor
      seenEmployee ||= !contractor
      layout = header
      sectionEnded = false
      continue
    }
    if (!layout) {
      // A plain heading is harmless, but do not ignore data-like rows before a header.
      const values = row.filter(cell => !empty(cell.value) || cell.formula !== undefined)
      if (values.length === 1 && typeof values[0]?.value === 'string'
        && ['PAYROLL', 'EMPLOYEES'].includes(label(values[0].value))) continue
      throw new Error(`Row ${sourceRow}: expected the payroll column headings.`)
    }

    const totalLabels = row.map(cell => label(cell.value))
    const totalIndex = totalLabels.findIndex(value => ['TOTAL', 'TOTAL AMOUNT', 'TOTAL PAYROLL'].includes(value))
    if (totalIndex >= 0) {
      const totalLabel = totalLabels[totalIndex]
      // A row with a named worker cannot be classified as a subtotal simply because a note says TOTAL.
      const isSubtotal = totalIndex === layout.name || (totalIndex >= layout.rateStart && totalIndex < layout.check && empty(row[layout.name]?.value))
      if (isSubtotal) {
        const key = totalLabel === 'TOTAL PAYROLL' ? 'totalCents' : category === 'employee' ? 'employeeCents' : 'contractorCents'
        if (totalsSeen.has(key)) throw new Error(`Row ${sourceRow}: repeated payroll total.`)
        if (key === 'totalCents' && !seenContractor) throw new Error(`Row ${sourceRow}: grand total precedes the contractor section.`)
        const amountColumns = key === 'totalCents' ? [layout.name + 1, layout.check] : [layout.check]
        const sequenceColumn = layout.name - 1
        const values = row.filter((cell, col) => {
          if (col === totalIndex || col === sequenceColumn && sequenceNumber(cell.value)) return false
          if (empty(cell.value) && cell.formula === undefined) return false
          if (!amountColumns.includes(col)) throw new Error(`Row ${sourceRow}: unexpected data in a total row.`)
          return true
        })
        if (values.length > 1) throw new Error(`Row ${sourceRow}: multiple amounts in a total row.`)
        totalsSeen.add(key)
        draft.reportedTotals[key] = reportedAmount(values[0])
        sectionEnded = true
        continue
      }
    }

    if (sectionEnded) throw new Error(`Row ${sourceRow}: unexpected data after a subtotal.`)
    const worker = parseWorker(row, layout, category, sourceRow, draft.warnings)
    if (worker) draft.rows.push(worker)
  }
  if (!seenEmployee || !seenContractor) throw new Error('Could not find both the employee and 1099 contractor sections.')
  if (!draft.rows.length) throw new Error('No workers were found in this worksheet.')
  return draft
}

export function resolveImportRow(row: ImportRow, decision: ImportRowDecision): PayrollEntry {
  const entry: PayrollEntry = { ...row.entry, rateHours: row.entry.rateHours.map(slot => ({ ...slot })) as PayrollEntry['rateHours'] }
  for (const index of new Set(decision.fixedPaySlots)) {
    const slot = entry.rateHours[index]
    if (!slot || !row.oneHourSlots.includes(index)) throw new Error('Invalid fixed pay selection.')
    entry.fixedPayCents += slot.rateCents
    entry.rateHours[index] = { rateCents: 0, hoursHundredths: 0 }
  }
  if (row.adjustmentNeedsReview) {
    if (!decision.adjustment) throw new Error('Review the notes/deductions before importing.')
    entry.deductionCents = decision.adjustment.deductionCents
    entry.notes = decision.adjustment.notes
  }
  calculateCheckCents(entry)
  return entry
}

export function reconcileImport(draft: ImportDraft, entries: PayrollEntry[]): { totals: PayrollTotals; warnings: string[] } {
  if (entries.length !== draft.rows.length) throw new Error('Import preview no longer matches the worksheet.')
  const totals = calculatePayrollTotals(entries)
  const warnings = [...draft.warnings]
  const names = new Set<string>()
  for (const [index, entry] of entries.entries()) {
    const row = draft.rows[index]
    if (!row || row.entry.id !== entry.id) throw new Error('Import preview no longer matches the worksheet.')
    const amount = calculateCheckCents(entry)
    const reported = row.reportedCheckCents
    if (reported === null) warnings.push(`Row ${row.sourceRow}: no usable check amount in workbook.`)
    else if (amount !== reported) warnings.push(`Row ${row.sourceRow}: workbook check ${formatCents(reported)}; calculated ${formatCents(amount)}.`)
    if (amount < 0) warnings.push(`Row ${row.sourceRow}: deductions exceed gross pay.`)
    const name = entry.name.trim().toLowerCase()
    if (names.has(name)) warnings.push(`Row ${row.sourceRow}: another worker has the same name. Both will be imported.`)
    names.add(name)
  }
  for (const [key, description] of [
    ['employeeCents', IMPORT_CATEGORY_NAMES.employee], ['contractorCents', IMPORT_CATEGORY_NAMES.contractor], ['totalCents', 'Grand total'],
  ] as const) {
    const reported = draft.reportedTotals[key]
    if (reported === null) warnings.push(`${description}: no usable workbook total.`)
    else if (reported !== totals[key]) warnings.push(`${description}: workbook ${formatCents(reported)}; calculated ${formatCents(totals[key])}.`)
  }
  return { totals, warnings }
}

export function validateImportDate(startDate: DateOnly, savedDates: readonly DateOnly[]): DateOnly {
  const endDate = endDateFor(startDate)
  if (savedDates.includes(startDate)) throw new Error('A payroll already exists for this period. Choose another date.')
  if (savedDates.some(date => (Date.parse(startDate) - Date.parse(date)) % (14 * 86_400_000) !== 0)) {
    throw new Error('Choose a start date on your existing two-week schedule.')
  }
  return endDate
}

export function createImportedPeriod(startDate: DateOnly, entries: PayrollEntry[], savedDates: DateOnly[], newId: () => string): PayPeriod {
  if (!entries.length) throw new Error('Import requires at least one person.')
  const period = {
    startDate, endDate: validateImportDate(startDate, savedDates),
    entries: entries.map(entry => ({ ...entry, id: newId(), rateHours: entry.rateHours.map(slot => ({ ...slot })) as PayrollEntry['rateHours'] })),
  }
  validatePayPeriod(period)
  return period
}
