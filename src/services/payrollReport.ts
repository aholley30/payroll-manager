import type { PayPeriod, PayrollCategory, PayrollEntry } from '@/contracts/payroll'
import { validatePayPeriod } from '@/services/payPeriod'
import { calculateCheckCents, calculatePayrollTotals } from '@/services/payroll'
import { formatDateRange } from '@/services/payrollFormat'

export const reportColumns = [
  'Name', 'Rate 1', 'Hours 1', 'Rate 2', 'Hours 2', 'Rate 3', 'Hours 3',
  'Fixed pay', 'Bonus', 'Deduction', 'Check amount', 'Notes',
] as const

export interface ReportRow extends PayrollEntry {
  checkCents: number
}

export interface ReportGroup {
  label: string
  category: PayrollCategory
  rows: ReportRow[]
  subtotalCents: number
}

export interface PayrollReport {
  dateRange: string
  filenameStem: string
  groups: ReportGroup[]
  totalCents: number
}

export function createPayrollReport(period: PayPeriod): PayrollReport {
  validatePayPeriod(period)
  const totals = calculatePayrollTotals(period.entries)
  const group = (
    category: PayrollCategory, label: string, subtotalCents: number,
  ): ReportGroup => ({
    category, label, subtotalCents,
    rows: period.entries.filter(entry => entry.category === category)
      .map(entry => ({ ...entry, checkCents: calculateCheckCents(entry) })),
  })
  return {
    dateRange: formatDateRange(period.startDate, period.endDate),
    filenameStem: `Payroll_${period.startDate}_to_${period.endDate}`,
    groups: [
      group('employee', 'Employees', totals.employeeCents),
      group('contractor', '1099 Contractors', totals.contractorCents),
    ],
    totalCents: totals.totalCents,
  }
}
