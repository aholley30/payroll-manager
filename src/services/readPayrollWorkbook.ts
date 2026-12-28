import readExcelFile from 'read-excel-file/browser'
import type { ImportSheet } from '@/contracts/payrollImport'

export const maximumWorkbookBytes = 5 * 1024 * 1024

/** Read values and cached formula results locally, never evaluate Excel formulas. */
export async function readPayrollWorkbook(file: Blob): Promise<ImportSheet[]> {
  if (file.size === 0 || file.size > maximumWorkbookBytes) {
    throw new Error('Choose a nonempty Excel workbook smaller than 5 MB.')
  }
  let sheets: ImportSheet[]
  try {
    // Avoid blob workers: the native app deliberately has a restrictive CSP.
    sheets = await readExcelFile(file, { detailed: true, worker: false })
  } catch {
    throw new Error('Could not read this Excel workbook. Choose a valid .xlsx file.')
  }
  if (sheets.length === 0 || sheets.length > 50 || sheets.some(
    sheet => sheet.cells.length > 1000 || sheet.cells.some(row => row.length > 100),
  )) {
    throw new Error('This workbook is too large to import. Use one payroll per worksheet.')
  }
  return sheets
}
