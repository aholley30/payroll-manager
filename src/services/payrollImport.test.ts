import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ImportCell, ImportSheet } from '@/contracts/payrollImport'
import { createImportedPeriod, parsePayrollSheet, reconcileImport, resolveImportRow, validateImportDate } from '@/services/payrollImport'
import { readPayrollWorkbook } from '@/services/readPayrollWorkbook'
import { calculateCheckCents } from '@/services/payroll'
import { copyPayrollPeriod } from '@/services/payPeriod'

const fixture = new Blob([readFileSync(new URL('../../tests/fixtures/legacy-payroll.xlsx', import.meta.url))])
const sheets = await readPayrollWorkbook(fixture)
const sample = sheets[0]!
const cell = (value: unknown): ImportCell => ({ value })
const clone = (): ImportSheet => structuredClone(sample)
const parse = () => parsePayrollSheet(clone())
const entriesOf = (draft: ReturnType<typeof parse>) => draft.rows.map(row => resolveImportRow(row, { fixedPaySlots: [] }))

describe('PDF-derived legacy payroll Excel import', () => {
  it('reads a genuine XLSX locally, ignores numbered blanks, reconciles all three totals', () => {
    const draft = parse()
    expect(draft.rows.filter(row => row.entry.category === 'employee')).toHaveLength(7)
    expect(draft.rows.filter(row => row.entry.category === 'contractor')).toHaveLength(6)
    expect(draft.rows[2]?.entry.rateHours).toEqual([
      { rateCents: 1625, hoursHundredths: 2850 },
      { rateCents: 1950, hoursHundredths: 575 },
      { rateCents: 2275, hoursHundredths: 250 },
    ])
    expect(draft.rows[3]?.entry).toMatchObject({ bonusCents: 5000, deductionCents: 12500, notes: '' })
    expect(draft.rows[12]?.entry.notes).toBe('Mileage noted')
    expect(reconcileImport(draft, entriesOf(draft))).toEqual({
      totals: { employeeCents: 682813, contractorCents: 432951, totalCents: 1115764 }, warnings: [],
    })
  })

  it('recognizes the layout when rows and columns have shifted, with repeated hours headers', () => {
    const sheet = clone()
    sheet.cells.unshift([], [cell('Payroll')], [])
    sheet.cells.splice(6, 0, [])
    sheet.cells = sheet.cells.map(row => [cell(null), ...row])
    expect(reconcileImport(parsePayrollSheet(sheet), entriesOf(parsePayrollSheet(sheet))).warnings).toEqual([])
  })

  it('recognizes the accepted CONTRACTORS header alias', () => {
    const sheet = clone()
    sheet.cells[19]![1] = cell('CONTRACTORS')
    const draft = parsePayrollSheet(sheet)
    expect(draft.rows.filter(row => row.entry.category === 'contractor')).toHaveLength(6)
    expect(reconcileImport(draft, entriesOf(draft)).warnings).toEqual([])
  })

  it('identifies salary, ambiguous flat payments and actual one-hour work without guessing', () => {
    const draft = parse()
    expect(draft.rows.filter(row => row.oneHourSlots.length).map(row => row.sourceRow)).toEqual([2, 7, 22])
    const row = draft.rows[0]!
    const fixed = resolveImportRow(row, { fixedPaySlots: [0] })
    expect(fixed.fixedPayCents).toBe(287500)
    expect(fixed.rateHours[0]).toEqual({ rateCents: 0, hoursHundredths: 0 })
    expect(calculateCheckCents(fixed)).toBe(calculateCheckCents(row.entry))
    expect(row.entry.fixedPayCents).toBe(0)
    expect(resolveImportRow(draft.rows[5]!, { fixedPaySlots: [] }).rateHours[0]).toEqual({ rateCents: 2400, hoursHundredths: 100 })
    expect(() => resolveImportRow(row, { fixedPaySlots: [1] })).toThrow('Invalid fixed pay')
  })

  it('requires explicit interpretation of positive and mixed notes/deductions', () => {
    const sheet = clone()
    sheet.cells[4]![10] = cell('Deduct $100')
    sheet.cells[5]![10] = cell(30)
    const draft = parsePayrollSheet(sheet)
    const row = draft.rows[3]!
    expect(row.adjustmentNeedsReview).toBe(true)
    expect(draft.rows[4]?.adjustmentNeedsReview).toBe(true)
    expect(() => resolveImportRow(row, { fixedPaySlots: [] })).toThrow('Review the notes')
    const entry = resolveImportRow(row, { fixedPaySlots: [], adjustment: { deductionCents: 10000, notes: 'Reviewed' } })
    expect(entry).toMatchObject({ deductionCents: 10000, notes: 'Reviewed' })
  })

  it('accepts signed currency text in deductions and exact text amounts', () => {
    const sheet = clone()
    sheet.cells[1]![2] = cell('$2,875.00')
    sheet.cells[4]![10] = cell('-$125.00')
    expect(reconcileImport(parsePayrollSheet(sheet), entriesOf(parsePayrollSheet(sheet))).warnings).toEqual([])
  })

  it('flags stale checks, absent cached totals, formula input values and duplicate names', () => {
    const sheet = clone()
    sheet.cells[2]![9] = { value: null, formula: 'C3*D3' }
    sheet.cells[3]![9] = cell(1)
    sheet.cells[3]![2] = { value: 16.25, formula: 'A1' }
    sheet.cells[3]![1] = cell('Example Employee B')
    sheet.cells[17]![9] = cell(5)
    sheet.cells[40]![9] = { value: null, formula: 'SUM(J21:J40)' }
    const draft = parsePayrollSheet(sheet)
    const { warnings } = reconcileImport(draft, entriesOf(draft))
    expect(warnings).toEqual(expect.arrayContaining([
      expect.stringContaining('cached formula result'),
      expect.stringContaining('no usable check'),
      expect.stringContaining('workbook check $1.00'),
      expect.stringContaining('same name'),
      expect.stringContaining('Employees: workbook $5.00'),
      expect.stringContaining('1099 Contractors: no usable workbook total'),
    ]))
    expect(draft.rows).toHaveLength(13)
  })

  it.each([['negative rate', 2, -10], ['too much precision', 3, 2.001], ['unknown cell', 11, 'extra'], ['bad bonus', 8, true]] as const)(
    'rejects %s with a source row instead of dropping data', (_label, column, value) => {
      const sheet = clone()
      sheet.cells[2]![column] = cell(value)
      expect(() => parsePayrollSheet(sheet)).toThrow('Row 3:')
    },
  )

  it('rejects unnamed paid rows, absent rate, missing input cache, and unsupported worksheets', () => {
    const sheet = clone()
    sheet.cells[2]![1] = cell(null)
    expect(() => parsePayrollSheet(sheet)).toThrow('no worker name')
    sheet.cells[2]![1] = cell('Worker')
    sheet.cells[2]![2] = cell(null)
    expect(() => parsePayrollSheet(sheet)).toThrow('no corresponding pay rate')
    sheet.cells[2]![2] = { value: null, formula: 'A1' }
    expect(() => parsePayrollSheet(sheet)).toThrow('no cached value')
    expect(() => parsePayrollSheet({ sheet: 'Unknown', cells: [[cell('Something else')]] })).toThrow('column headings')
  })

  it('rejects a malformed subtotal instead of treating paid workers as totals', () => {
    const sheet = clone()
    sheet.cells[2]![1] = cell('TOTAL')
    expect(() => parsePayrollSheet(sheet)).toThrow('unexpected data in a total row')
  })

  it('rejects invalid bytes, empty and oversized workbooks', async () => {
    await expect(readPayrollWorkbook(new Blob(['not a spreadsheet']))).rejects.toThrow('valid .xlsx')
    await expect(readPayrollWorkbook(new Blob())).rejects.toThrow('smaller than 5 MB')
    await expect(readPayrollWorkbook(new Blob([new Uint8Array(5 * 1024 * 1024 + 1)]))).rejects.toThrow('smaller than 5 MB')
  })

  it('anchors an explicit initial date, accepts aligned historical periods, rejects duplicates and overlaps', () => {
    expect(validateImportDate('2026-12-25', [])).toBe('2027-01-07')
    expect(validateImportDate('2026-12-11', ['2026-12-25'])).toBe('2026-12-24')
    expect(() => validateImportDate('2026-12-25', ['2026-12-25'])).toThrow('already exists')
    expect(() => validateImportDate('2026-12-26', ['2026-12-25'])).toThrow('two-week schedule')
    expect(() => validateImportDate('2026-02-30', [])).toThrow('Invalid calendar date')
  })

  it('uses fresh IDs and preserves correctly classified fixed pay in the next period', () => {
    const draft = parse()
    const entries = draft.rows.map(row => resolveImportRow(row, { fixedPaySlots: row.sourceRow === 2 ? [0] : [] }))
    let id = 0
    const period = createImportedPeriod('2026-12-05', entries, [], () => String(++id))
    const next = copyPayrollPeriod('2026-12-19', period)
    expect(period.entries[0]?.id).toBe('1')
    expect(next.entries[0]?.fixedPayCents).toBe(287500)
    expect(next.entries[5]?.rateHours[0]?.hoursHundredths).toBe(0)
    expect(next.entries[3]?.deductionCents).toBe(0)
  })
})
