import ExcelJS from 'exceljs'
import type { LocalFile } from '@/contracts/report'
import { reportColumns, type PayrollReport, type ReportRow } from '@/services/payrollReport'
import { formatCents, formatHundredths } from '@/services/payrollFormat'

const moneyFormat = '"$"#,##0.00;-"$"#,##0.00'
const decimalFormat = '0.00'

// Excel only retains 15 significant digits. Keep exceptional large values as
// exact text rather than exporting a numeric cell that Excel will round.
function amount(cents: number, currency = true): string | number {
  return Math.abs(cents) > 999_999_999_999_999
    ? (currency ? formatCents(cents) : formatHundredths(cents))
    : cents / 100
}

function rowValues(row: ReportRow): (string | number)[] {
  return [
    row.name,
    ...row.rateHours.flatMap(slot => [amount(slot.rateCents), amount(slot.hoursHundredths, false)]),
    amount(row.fixedPayCents), amount(row.bonusCents), amount(-row.deductionCents),
    amount(row.checkCents), row.notes,
  ]
}

export async function createExcelReport(report: PayrollReport): Promise<LocalFile> {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Payroll', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 3 }],
  })
  const widths = [27, 13, 11, 13, 11, 13, 11, 15, 13, 15, 16, 38]
  widths.forEach((width, index) => {
    sheet.getColumn(index + 1).width = width
  })
  for (const index of [2, 4, 6, 8, 9, 10, 11]) sheet.getColumn(index).numFmt = moneyFormat
  for (const index of [3, 5, 7]) sheet.getColumn(index).numFmt = decimalFormat
  sheet.getColumn(1).alignment = { wrapText: true, vertical: 'top' }
  sheet.getColumn(12).alignment = { wrapText: true, vertical: 'top' }

  sheet.mergeCells('A1:L1')
  sheet.getCell('A1').value = 'Payroll'
  sheet.getCell('A1').font = { size: 18, bold: true }
  sheet.mergeCells('A2:L2')
  sheet.getCell('A2').value = report.dateRange
  const header = sheet.addRow([...reportColumns])
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF334155' } }

  function addTotal(label: string, cents: number) {
    const row = sheet.addRow([label])
    row.getCell(11).value = amount(cents)
    row.font = { bold: true }
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } }
  }

  for (const group of report.groups) {
    const heading = sheet.addRow([group.label])
    sheet.mergeCells(heading.number, 1, heading.number, 12)
    heading.font = { bold: true }
    for (const entry of group.rows) {
      // ExcelJS strings remain literal text, even if a name or note starts with '='.
      if (entry.name.length > 32767 || entry.notes.length > 32767) {
        throw new Error('A name or note exceeds Excel’s cell length limit.')
      }
      sheet.addRow(rowValues(entry))
    }
    addTotal(`${group.label} subtotal`, group.subtotalCents)
    sheet.addRow([])
  }
  addTotal('Grand total', report.totalCents)
  const buffer = await workbook.xlsx.writeBuffer()
  return {
    filename: `${report.filenameStem}.xlsx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    bytes: new Uint8Array(buffer),
  }
}
