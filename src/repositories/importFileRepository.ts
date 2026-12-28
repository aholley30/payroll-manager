import { open } from '@tauri-apps/plugin-dialog'
import { readFile, stat } from '@tauri-apps/plugin-fs'
import { maximumWorkbookBytes, readPayrollWorkbook } from '@/services/readPayrollWorkbook'
import type { ImportSheet } from '@/contracts/payrollImport'

export async function choosePayrollWorkbook(): Promise<ImportSheet[] | null> {
  const path = await open({
    title: 'Choose existing payroll workbook', multiple: false, directory: false,
    filters: [{ name: 'Excel workbook', extensions: ['xlsx'] }],
  })
  if (!path) return null
  if (!path.toLowerCase().endsWith('.xlsx')) throw new Error('Choose an Excel .xlsx workbook.')
  let bytes: Uint8Array<ArrayBuffer>
  try {
    const info = await stat(path)
    if (!info.isFile || info.size === 0 || info.size > maximumWorkbookBytes) {
      throw new Error('Invalid file size')
    }
    bytes = await readFile(path)
  } catch {
    throw new Error('Could not read the selected workbook. Choose a readable .xlsx file smaller than 5 MB.')
  }
  return readPayrollWorkbook(new Blob([bytes]))
}
