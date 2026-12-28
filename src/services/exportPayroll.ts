import type { PayPeriod } from '@/contracts/payroll'
import type { LocalFile, ReportFormat } from '@/contracts/report'
import { createPayrollReport } from '@/services/payrollReport'

export async function exportPayroll(period: PayPeriod, format: ReportFormat): Promise<LocalFile> {
  const report = createPayrollReport(period)
  // Keep report libraries out of the initial payroll entry bundle.
  if (format === 'xlsx') {
    const { createExcelReport } = await import('@/services/excelReport')
    return createExcelReport(report)
  }
  const { createPdfReport } = await import('@/services/pdfReport')
  return createPdfReport(report)
}
