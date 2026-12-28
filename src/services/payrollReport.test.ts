import { describe, expect, it } from 'vitest'
import ExcelJS from 'exceljs'
import type { PayPeriod } from '@/contracts/payroll'
import { createPayrollEntry } from '@/services/payroll'
import { endDateFor } from '@/services/payPeriod'
import { createPayrollReport } from '@/services/payrollReport'
import { createExcelReport } from '@/services/excelReport'
import { createPdfDefinition, createPdfReport } from '@/services/pdfReport'

function sample(): PayPeriod {
  const employee = createPayrollEntry('employee', 'Example Émployee', 'employee')
  employee.rateHours = [
    { rateCents: 2000, hoursHundredths: 8000 },
    { rateCents: 1500, hoursHundredths: 50 },
    { rateCents: 1, hoursHundredths: 50 },
  ]
  employee.fixedPayCents = 10000
  employee.bonusCents = 500
  employee.deductionCents = 2500
  employee.notes = '=literal note\nSecond line'
  const contractor = createPayrollEntry('contractor', 'Example Contractor', 'contractor')
  contractor.fixedPayCents = 25
  contractor.deductionCents = 100
  return { startDate: '2026-12-05', endDate: endDateFor('2026-12-05'), entries: [employee, contractor] }
}

describe('payroll reports', () => {
  it('groups all entries and uses the exact payroll calculations, including negative checks', () => {
    const report = createPayrollReport(sample())
    expect(report.groups.map(group => [group.label, group.rows.length, group.subtotalCents]))
      .toEqual([['Employees', 1, 168751], ['1099 Contractors', 1, -75]])
    expect(report.totalCents).toBe(168676)
    expect(report.filenameStem).toBe('Payroll_2026-12-05_to_2026-12-18')
  })

  it('writes an actual XLSX with all payroll inputs, literal notes and check/subtotal values', async () => {
    const report = createPayrollReport(sample())
    const file = await createExcelReport(report)
    const reopened = new ExcelJS.Workbook()
    await reopened.xlsx.load(new Uint8Array(file.bytes).buffer)
    const sheet = reopened.getWorksheet('Payroll')!
    expect(sheet.getRow(5).values).toEqual([
      undefined, 'Example Émployee', 20, 80, 15, 0.5, 0.01, 0.5,
      100, 5, -25, 1687.51, '=literal note\nSecond line',
    ])
    expect(sheet.getCell('K6').value).toBe(1687.51)
    expect(sheet.getCell('K9').value).toBe(-0.75)
    expect(sheet.getCell('K10').value).toBe(-0.75)
    expect(sheet.getCell('K12').value).toBe(1686.76)
    expect(sheet.getCell('L5').type).toBe(ExcelJS.ValueType.String)
    expect(file.filename).toBe('Payroll_2026-12-05_to_2026-12-18.xlsx')
  })

  it('exports exact text when Excel cannot preserve all cents', async () => {
    const period = sample()
    period.entries = [createPayrollEntry('large', 'Large example', 'employee')]
    period.entries[0]!.fixedPayCents = Number.MAX_SAFE_INTEGER
    const file = await createExcelReport(createPayrollReport(period))
    const reopened = new ExcelJS.Workbook()
    await reopened.xlsx.load(new Uint8Array(file.bytes).buffer)
    expect(reopened.getWorksheet('Payroll')!.getCell('K5').value).toBe('$90,071,992,547,409.91')
  })

  it('includes both categories, all rate/hour slots, notes, subtotals and grand totals in a real PDF', async () => {
    const report = createPayrollReport(sample())
    const contents = JSON.stringify(createPdfDefinition(report))
    for (const expected of ['Employees', '1099 Contractors', 'Example Émployee', 'Example Contractor',
      '$20.00', '80.00', '$15.00', '$0.01', '0.50', '$100.00', '$5.00', '-$25.00',
      '$1,687.51', '-$0.75', '$1,686.76', '=literal note', 'Second line']) {
      expect(contents).toContain(expected)
    }
    const file = await createPdfReport(report)
    expect(new TextDecoder().decode(file.bytes.slice(0, 5))).toBe('%PDF-')
    expect(file.bytes.length).toBeGreaterThan(1000)
    expect(file.filename).toBe('Payroll_2026-12-05_to_2026-12-18.pdf')
  })

  it('includes both empty categories and a zero grand total', () => {
    const report = createPayrollReport({ ...sample(), entries: [] })
    expect(report.groups.map(group => group.subtotalCents)).toEqual([0, 0])
    expect(report.totalCents).toBe(0)
  })
})
