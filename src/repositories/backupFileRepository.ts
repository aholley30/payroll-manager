import { open } from '@tauri-apps/plugin-dialog'
import { BaseDirectory, mkdir, readTextFile, writeFile } from '@tauri-apps/plugin-fs'
import { appLocalDataDir, join } from '@tauri-apps/api/path'
import type { LocalFile } from '@/contracts/report'
import type { PayrollBackup } from '@/contracts/backup'
import { parseBackup } from '@/services/payrollBackup'

const directory = 'backups'
const lastBackupKey = 'payroll-manager:last-backup'

export async function chooseBackupFile(): Promise<PayrollBackup | null> {
  const path = await open({
    title: 'Choose payroll backup', multiple: false, directory: false,
    filters: [{ name: 'Payroll backup', extensions: ['json'] }],
  })
  if (path === null) return null
  return parseBackup(await readTextFile(path))
}

export async function saveSafetyBackup(file: LocalFile): Promise<string> {
  // App-owned directory only; a unique filename and createNew prevent overwrites.
  const filename = file.filename.replace(/\.json$/, `_${crypto.randomUUID()}.json`)
  const relativePath = await join(directory, filename)
  const absolutePath = await join(await appLocalDataDir(), relativePath)
  await mkdir(directory, { baseDir: BaseDirectory.AppLocalData, recursive: true })
  await writeFile(relativePath, file.bytes, { baseDir: BaseDirectory.AppLocalData, createNew: true })
  return absolutePath
}

// Only the timestamp of a completed manual backup, not payroll data or paths.
export function lastBackupDate(): string | null {
  try {
    const date = localStorage.getItem(lastBackupKey)
    return date && Number.isFinite(Date.parse(date)) ? date : null
  } catch {
    return null
  }
}

export function rememberBackupDate(date: string) {
  try {
    localStorage.setItem(lastBackupKey, date)
  } catch {
    // The backup has already succeeded; a metadata failure must not report data loss.
  }
}
