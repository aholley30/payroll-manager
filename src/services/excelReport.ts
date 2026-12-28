import writeExcelFile, { type CellObject, type Row } from 'write-excel-file/browser'
import type { LocalFile } from '@/contracts/report'
import { reportColumns, type PayrollReport, type ReportRow } from '@/services/payrollReport'
import { formatCents, formatHundredths } from '@/services/payrollFormat'

const moneyFormat = '"$"#,##0.00;-"$"#,##0.00'
const decimalFormat = '0.00'

// Excel only retains 15 significant digits. Keep exceptional large values as
// exact text rather than exporting a numeric cell that Excel will round.
function amount(cents: number, currency = true): CellObject {
  if (Math.abs(cents) > 999_999_999_999_999) {
    return { type: String, value: currency ? formatCents(cents) : formatHundredths(cents) }
  }
  return { type: Number, value: cents / 100, format: currency ? moneyFormat : decimalFormat }
}

function rowValues(row: ReportRow): Row {
  if (row.name.length > 32767 || row.notes.length > 32767) {
    throw new Error('A name or note exceeds Excel’s cell length limit.')
  }
  // Explicit string cells remain literal, even if a name or note starts with '='.
  return [
    { value: row.name, type: String, wrap: true, alignVertical: 'top' },
    ...row.rateHours.flatMap(slot => [amount(slot.rateCents), amount(slot.hoursHundredths, false)]),
    amount(row.fixedPayCents), amount(row.bonusCents), amount(-row.deductionCents),
    amount(row.checkCents), { value: row.notes, type: String, wrap: true, alignVertical: 'top' },
  ]
}

function totalRow(label: string, cents: number): Row {
  return [
    { value: label, type: String, fontWeight: 'bold', backgroundColor: '#e2e8f0', columnSpan: 10 },
    ...Array.from({ length: 9 }, () => null),
    { ...amount(cents), fontWeight: 'bold', backgroundColor: '#e2e8f0' },
    { backgroundColor: '#e2e8f0', value: '', type: String },
  ]
}

export async function createExcelReport(report: PayrollReport): Promise<LocalFile> {
  const rows: Row[] = [
    [{ value: 'Payroll', type: String, fontSize: 18, fontWeight: 'bold', columnSpan: 12 }],
    [{ value: report.dateRange, type: String, columnSpan: 12 }],
    reportColumns.map(value => ({
      value, type: String, fontWeight: 'bold', backgroundColor: '#334155', textColor: '#ffffff',
    })),
  ]
  for (const group of report.groups) {
    rows.push([{ value: group.label, type: String, fontWeight: 'bold', columnSpan: 12 }])
    rows.push(...group.rows.map(rowValues), totalRow(`${group.label} subtotal`, group.subtotalCents), [])
  }
  rows.push(totalRow('Grand total', report.totalCents))
  const buffer = await writeExcelFile(rows, {
    sheet: 'Payroll', orientation: 'landscape', stickyRowsCount: 3,
    columns: [27, 13, 11, 13, 11, 13, 11, 15, 13, 15, 16, 38].map(width => ({ width })),
  }, { worker: false }).toArrayBuffer()
  return {
    filename: `${report.filenameStem}.xlsx`,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    bytes: new Uint8Array(buffer),
  }
}
